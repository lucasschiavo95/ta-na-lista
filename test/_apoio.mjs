import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { lerTexto } from '../src/logica.js';

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const ADMIN = { authorization: `Basic ${Buffer.from('admin:senha-bem-comprida').toString('base64')}` };

export async function subir({ leitor, payments, env = {} } = {}) {
  const pix = { status: 'PENDING', criados: 0, falha: false };
  const pagar = payments === null ? null : {
    async cobrar({ amount }) { if (pix.falha) throw new Error('fora do ar'); pix.criados++; return { id: `${env.STRIPE_SECRET_KEY ? 'cs_test_' : 'pix_'}${pix.criados}`, amount, brCode: env.STRIPE_SECRET_KEY ? 'https://checkout.stripe.com/c/pay/x' : 'CODIGO', qrImage: '', expiresAt: Date.now() + 3_600_000 }; },
    status: async () => pix.status,
  };
  const db = openDb(':memory:');
  const config = loadConfig({ ADMIN_PASSWORD: 'senha-bem-comprida', ABACATEPAY_WEBHOOK_SECRET: 'segredo', CONTACT_EMAIL: 'oi@exemplo.com', SEASON_END: '2099-03-31', ...env });
  const ler = leitor === undefined ? async () => ({ itens: lerTexto('2 cadernos\n1 tesoura\n4 rolos de papel higiênico'), uso: { entrada: 5000, saida: 900 } }) : leitor;
  const { server, fila } = createApp({ config, db, payments: pagar, leitor: ler, log: { info() {}, error() {} } });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const cliente = (cookie = '') => ({
    cookie,
    get: (p, headers = {}) => fetch(base + p, { headers: { cookie, ...headers }, redirect: 'manual' }),
    texto: async (p, headers = {}) => (await fetch(base + p, { headers: { cookie, ...headers } })).text(),
    post: (p, body = {}, headers = {}) => fetch(base + p, { method: 'POST', body: body instanceof FormData ? body : new URLSearchParams(body), headers: { cookie, ...headers }, redirect: 'manual' }),
  });
  const visita = cliente();
  const loja = async (email = 'ana@loja.com', nome = 'Papelaria da Ana') => {
    const r = await visita.post('/criar-conta', { nome, whatsapp: '(11) 95555-0100', email, senha: 'uma senha boa' });
    if (r.status !== 303) throw new Error(await r.text());
    const { id, slug } = db.lojaPorEmail(email);
    return { ...cliente(r.headers.get('set-cookie').split(';')[0]), id, slug, setCookie: r.headers.get('set-cookie') };
  };
  const mandar = async (slug, conteudo) => {
    const form = new FormData();
    if (typeof conteudo === 'string') form.set('texto', conteudo);
    else for (const a of conteudo) form.append('fotos', new Blob([a]), 'x');
    const r = await visita.post(`/l/${slug}`, form);
    await fila.vazia();
    return { r, id: r.headers.get('location')?.match(/^\/p\/([\w-]+)$/)?.[1] };
  };
  const pedir = async (slug, conteudo, campos = {}) => {
    const { id } = await mandar(slug, conteudo);
    await visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '11 95555-0101', ...campos });
    return id;
  };
  const webhook = (id = 'pix_1', segredo = 'segredo') => fetch(`${base}/webhooks/abacatepay?webhookSecret=${segredo}`, { method: 'POST', body: JSON.stringify({ event: 'transparent.completed', data: { transparent: { id } } }) });
  return { base, db, pix, fila, visita, loja, mandar, pedir, webhook, close() { server.closeAllConnections(); server.close(); db.close(); } };
}
