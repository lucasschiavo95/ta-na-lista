// Duas formas de cobrar, com o mesmo formato: cobrar() e status().
// Pix pela API v2 da AbacatePay, que exige CNPJ. Formato conferido nos pacotes oficiais
// @abacatepay/types 4.1.1 e @abacatepay/sdk 3.1.1.
import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.abacatepay.com/v2';

export function createAbacatePay({ apiKey, fetch = globalThis.fetch }) {
  async function call(method, path, body) {
    const res = await fetch(API + path, {
      method,
      signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.data) throw new Error(`AbacatePay respondeu ${res.status} em ${path.split('?')[0]}`);
    return json.data;
  }
  return {
    async cobrar({ amount, externalId, description }) {
      const data = await call('POST', '/transparents/create', {
        method: 'PIX', data: { amount, externalId, description, expiresIn: 3600 },
      });
      if (data.amount !== amount) throw new Error('AbacatePay devolveu um valor diferente do pedido');
      return { id: data.id, amount, brCode: data.brCode, qrImage: data.brCodeBase64, expiresAt: Date.parse(data.expiresAt) };
    },
    status: async (id) => (await call('GET', `/transparents/check?id=${encodeURIComponent(id)}`)).status,
  };
}

// Cartão pela página de pagamento da Stripe, que aceita conta com CPF. O número do cartão nunca passa por aqui.
// Formato conferido no pacote oficial stripe 23.4.0.
export function createStripe({ apiKey, retorno, fetch = globalThis.fetch }) {
  async function call(method, path, campos, chave) {
    const res = await fetch(`https://api.stripe.com/v1${path}`, {
      method,
      signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${apiKey}`, 'stripe-version': '2026-12-16.endive', ...(chave && { 'idempotency-key': chave }) },
      body: campos && new URLSearchParams(campos),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.id) throw new Error(`Stripe respondeu ${res.status}${json?.error?.code ? ` (${json.error.code})` : ''}`);
    return json;
  }
  return {
    async cobrar({ amount, externalId, description }) {
      const s = await call('POST', '/checkout/sessions', {
        mode: 'payment', locale: 'pt-BR', 'payment_method_types[0]': 'card', client_reference_id: externalId, success_url: retorno,
        'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': 'brl',
        'line_items[0][price_data][unit_amount]': amount, 'line_items[0][price_data][product_data][name]': description,
      }, `${externalId}-${amount}`);
      if (s.amount_total !== amount || s.currency !== 'brl') throw new Error('Stripe devolveu um valor diferente do pedido');
      if (!/^https:\/\//.test(s.url ?? '')) throw new Error('Stripe não devolveu a página de pagamento');
      return { id: s.id, amount, brCode: s.url, qrImage: '', expiresAt: s.expires_at * 1000 };
    },
    async status(id) {
      const s = await call('GET', `/checkout/sessions/${encodeURIComponent(id)}`);
      return s.payment_status === 'paid' ? 'PAID' : s.status === 'expired' ? 'EXPIRED' : 'PENDING';
    },
  };
}

/** Novas cobranças pela Stripe quando houver chave. As antigas continuam conferidas onde nasceram. */
export function createPayments({ stripe, abacate }) {
  const novo = stripe ?? abacate;
  return novo && {
    cobrar: novo.cobrar,
    async status(id) {
      const dono = id.startsWith('cs_') ? stripe : abacate;
      if (!dono) throw new Error('falta a chave do meio de pagamento desta cobrança');
      return dono.status(id);
    },
  };
}

const safeEqual = (a, b) => {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Aceita os dois formatos da AbacatePay: secret na URL (antigo) e Standard Webhooks. */
export function isWebhookAuthentic({ raw, headers, urlSecret, secret, now = Date.now() }) {
  if (!secret) return false;
  if (urlSecret) return safeEqual(urlSecret, secret);
  const id = headers['webhook-id'];
  const timestamp = headers['webhook-timestamp'];
  const signature = headers['webhook-signature'];
  if (!id || !signature || !/^\d+$/.test(timestamp ?? '') || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const key = secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : Buffer.from(secret);
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${raw}`).digest('base64');
  return signature.split(' ').some((s) => s.startsWith('v1,') && safeEqual(s.slice(3), expected));
}

/** Cabeçalho stripe-signature: t=segundos,v1=assinatura. A chave é o segredo inteiro, com o whsec_. */
export function isStripeAuthentic({ raw, headers, secret, now = Date.now() }) {
  const partes = String(headers['stripe-signature'] ?? '').split(',').map((s) => s.trim().split('='));
  const t = partes.find(([k]) => k === 't')?.[1];
  if (!secret || !/^\d+$/.test(t ?? '') || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
  return partes.some(([k, v]) => k === 'v1' && safeEqual(v, expected));
}
