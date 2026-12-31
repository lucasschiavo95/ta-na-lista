import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { subir } from './_apoio.mjs';

const abertos = [];
const abrir = async (o) => { const s = await subir(o); abertos.push(s); return s; };
after(() => abertos.forEach((s) => s.close()));

test('o número de contato aceita os jeitos comuns de escrever, e um errado não derruba o site', () => {
  const de = (v) => loadConfig({ CONTACT_WHATSAPP: v }).contactWhatsapp;
  for (const v of ['11 95555-0100', '(11) 95555-0100', '+55 11 95555-0100', '5511955550100']) assert.equal(de(v), '11955550100', v);
  for (const v of ['', undefined, '123', 'SEU-NUMERO', '055119555501001']) assert.equal(de(v), '', String(v));
});

test('sem número, o contato é o e-mail; com número, é o WhatsApp com a mensagem escrita', async () => {
  const so = await (await abrir()).visita.texto('/');
  assert.match(so, /Ficou com outra dúvida/); assert.match(so, /mailto:oi@exemplo\.com\?subject=/); assert.doesNotMatch(so, /wa\.me/);
  const s = await abrir({ env: { CONTACT_WHATSAPP: '(11) 95555-0199' } });
  const com = await s.visita.texto('/');
  assert.match(com, /https:\/\/wa\.me\/5511955550199\?text=Oi/); assert.match(com, /\(11\) 95555-0199/); assert.doesNotMatch(com, /mailto:/);
  assert.match(await s.visita.texto('/entrar'), /wa\.me\/5511955550199[^>]*>Chame no WhatsApp/);
  assert.match(await s.visita.texto('/privacidade'), /oi@exemplo\.com/);
});

test('sem nenhum contato, a página não mostra um botão que não leva a lugar nenhum', async () => {
  const t = await (await abrir({ env: { CONTACT_EMAIL: '' } })).visita.texto('/');
  assert.doesNotMatch(t, /Ficou com outra dúvida|mailto:|wa\.me/);
});

test('sem pagamento ligado, a papelaria sabe com quem falar para ativar o plano', async () => {
  const s = await abrir({ payments: null, env: { CONTACT_WHATSAPP: '11955550199' } });
  const t = await (await s.loja()).texto('/plano');
  assert.match(t, /Para ativar o plano, fale com a gente/);
  assert.match(decodeURIComponent(t), /wa\.me\/5511955550199\?text=Oi! Sou da Papelaria da Ana e quero ativar/);
});

test('a papelaria põe o site na tela do celular, e a página da família não oferece o painel', async () => {
  const s = await abrir(); const a = await s.loja();
  assert.match(await a.texto('/painel'), /rel="manifest"/);
  assert.doesNotMatch(await s.visita.texto(`/l/${a.slug}`), /rel="manifest"|apple-touch-icon/);
  const r = await s.visita.get('/app.webmanifest'); const m = await r.json();
  assert.match(r.headers.get('content-type'), /manifest\+json/); assert.match(r.headers.get('content-security-policy'), /manifest-src 'self'/);
  assert.equal(m.start_url, '/painel');
  for (const { src, sizes } of [...m.icons, { src: '/icone-180.png', sizes: '180x180' }]) {
    const i = await s.visita.get(src); const b = Buffer.from(await i.arrayBuffer());
    assert.equal(i.status, 200, src); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, sizes, src);
  }
});

test('a promessa de devolução da página inicial é a mesma dos termos', async () => {
  const s = await abrir();
  assert.match(await s.visita.texto('/'), /7 dias para desistir e receber o valor de volta/);
  assert.match(await s.visita.texto('/termos'), /desistir em até 7 dias após o pagamento e receber o valor de volta/);
  assert.ok(readFileSync(new URL('../.env.example', import.meta.url), 'utf8').includes('CONTACT_WHATSAPP='));
});

test('a página inicial diz em quanto tempo a primeira lista fica pronta, e quando o prazo começa', async () => {
  const a = await subir({ payments: null, leitor: null }); const html = await a.visita.texto('/'); assert.match(html, /Primeira lista pronta em até 2 dias<\/strong> depois que você manda a lista e os preços/); assert.equal(html.match(/em até \d+ dias?/g).every((x) => x === 'em até 2 dias'), true); a.close();
});
