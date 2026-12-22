// Pix pela API v2 da AbacatePay. Formato conferido nos pacotes oficiais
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
    async createPix({ amount, externalId, description }) {
      const data = await call('POST', '/transparents/create', {
        method: 'PIX', data: { amount, externalId, description, expiresIn: 3600 },
      });
      if (data.amount !== amount) throw new Error('AbacatePay devolveu um valor diferente do pedido');
      return { id: data.id, amount, brCode: data.brCode, qrImage: data.brCodeBase64, expiresAt: Date.parse(data.expiresAt) };
    },
    status: async (id) => (await call('GET', `/transparents/check?id=${encodeURIComponent(id)}`)).status,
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
