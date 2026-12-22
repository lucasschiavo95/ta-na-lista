import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createPayments, createStripe, isStripeAuthentic } from '../src/payments.js';
import { loadConfig } from '../src/config.js';
import { subir } from './_apoio.mjs';

const SEGREDO = 'whsec_teste';
const assinar = (raw, t = Math.floor(Date.now() / 1000), segredo = SEGREDO) => ({ 'stripe-signature': `t=${t},v1=${createHmac('sha256', segredo).update(`${t}.${raw}`).digest('hex')},v0=x` });

test('Stripe: monta a cobrança em reais, confere o valor e lê a situação', async () => {
  let pedido; let resposta = { id: 'cs_live_1', url: 'https://checkout.stripe.com/c/pay/1', amount_total: 49000, currency: 'brl', expires_at: 2_000_000_000 }; let ok = true;
  const s = createStripe({ apiKey: 'chave', retorno: 'https://x.com/pago', fetch: async (url, o) => { pedido = { url, ...o }; return { ok, status: ok ? 200 : 400, json: async () => resposta }; } });
  const c = await s.cobrar({ amount: 49000, externalId: 'loja-1', description: 'Pacote' });
  assert.deepEqual(c, { id: 'cs_live_1', amount: 49000, brCode: 'https://checkout.stripe.com/c/pay/1', qrImage: '', expiresAt: 2_000_000_000_000 });
  assert.equal(pedido.url, 'https://api.stripe.com/v1/checkout/sessions'); assert.equal(pedido.headers['idempotency-key'], 'loja-1-49000');
  assert.equal(pedido.body.get('line_items[0][price_data][unit_amount]'), '49000'); assert.equal(pedido.body.get('payment_method_types[0]'), 'card');
  resposta = { ...resposta, amount_total: 490 }; await assert.rejects(s.cobrar({ amount: 49000, externalId: 'a', description: 'b' }), /valor diferente/);
  for (const [r, esperado] of [[{ status: 'open', payment_status: 'unpaid' }, 'PENDING'], [{ status: 'complete', payment_status: 'paid' }, 'PAID'], [{ status: 'expired', payment_status: 'unpaid' }, 'EXPIRED']]) { resposta = { id: 'cs_1', ...r }; assert.equal(await s.status('cs_1'), esperado); }
  ok = false; resposta = { error: { code: 'api_key_expired', message: 'chave sk_live_abc' } }; await assert.rejects(s.status('cs_1'), (e) => /400 \(api_key_expired\)/.test(e.message) && !e.message.includes('sk_live'));
});

test('Stripe: assinatura do aviso', () => {
  const raw = '{"a":1}'; const agora = Math.floor(Date.now() / 1000);
  assert.ok(isStripeAuthentic({ raw, headers: assinar(raw), secret: SEGREDO }));
  for (const [headers, secret, corpo] of [[assinar(raw, agora - 301), SEGREDO, raw], [assinar(raw, agora, 'outro'), SEGREDO, raw], [assinar(raw), SEGREDO, '{"a":2}'], [{}, SEGREDO, raw], [assinar(raw, agora, ''), '', raw]]) assert.equal(isStripeAuthentic({ raw: corpo, headers, secret }), false);
});

test('cada cobrança é conferida onde nasceu', async () => {
  const falso = (nome) => ({ cobrar: async () => nome, status: async () => nome });
  const p = createPayments({ stripe: falso('S'), abacate: falso('A') });
  assert.deepEqual([await p.cobrar(), await p.status('cs_1'), await p.status('pix_1')], ['S', 'S', 'A']);
  assert.equal(createPayments({ stripe: null, abacate: null }), null); await assert.rejects(createPayments({ stripe: null, abacate: falso('A') }).status('cs_1'), /falta a chave/);
  assert.throws(() => loadConfig({ STRIPE_SECRET_KEY: 'x' }), /PUBLIC_URL/);
});

test('cartão: do botão ao plano ativo, com link curto e aviso falso recusado', async () => {
  const a = await subir({ env: { STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: SEGREDO, PUBLIC_URL: 'https://loja.exemplo' } }); const ana = await a.loja();
  assert.match(await ana.texto('/plano'), /Pagar com cartão/); await ana.post('/plano/pagar');
  const tela = await ana.texto('/plano'); assert.match(tela, /Pague R\$\s490,00 com cartão/); assert.match(tela, /https:\/\/loja\.exemplo\/pagar\/cs_test_1/); assert.doesNotMatch(tela, /Pix/);
  const r = await a.visita.get('/pagar/cs_test_1'); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), 'https://checkout.stripe.com/c/pay/x');
  assert.equal((await a.visita.get('/pagar/cs_test_9')).status, 404);
  const raw = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid' } } });
  const avisar = (headers) => fetch(`${a.base}/webhooks/stripe`, { method: 'POST', body: raw, headers });
  assert.equal((await avisar({})).status, 401);
  assert.equal((await avisar(assinar(raw))).status, 200); assert.equal(a.db.loja(ana.id).pago_ate, null, 'o aviso sozinho não libera: a API ainda diz pendente');
  a.pix.status = 'PAID'; await avisar(assinar(raw)); await avisar(assinar(raw));
  assert.ok(a.db.loja(ana.id).pago_ate > Date.now()); assert.deepEqual({ ...a.db.receita() }, { n: 1, total: 49000 });
  assert.match(await a.visita.texto('/pagar/cs_test_1'), /Já está pago/); assert.match(await a.visita.texto('/pago'), /Obrigado/); assert.match(await a.visita.texto('/privacidade'), /Stripe/);
  a.close();
});
