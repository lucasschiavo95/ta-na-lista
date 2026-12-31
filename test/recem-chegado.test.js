import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { subir } from './_apoio.mjs';

const precificar = async (a, ana) => { await ana.post('/listas', { varias: '# Colégio A | 4º ano\n1 tesoura\n1 mochila' }); const l = a.db.listas(ana.id)[0]; await ana.post('/precos', Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, '10'], [`comp:${i.codigo}`, '20']]))); return l; };

test('quem se cadastra sozinho é convidado a ligar a resposta na hora, só quando as listas têm preço', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); const convite = /Deixe a família se atender sozinha/;
  assert.doesNotMatch(await ana.texto('/painel'), convite);
  await ana.post('/listas', { varias: '# Colégio A | 4º ano\n1 tesoura' }); assert.doesNotMatch(await ana.texto('/painel'), convite);
  await precificar(a, ana); const t = await ana.texto('/painel'); assert.match(t, convite); assert.match(t, /Ela usa 1 dos 3 orçamentos grátis/); assert.doesNotMatch(t, />\s*0\s*</, 'um zero solto na tela');
  const r = await ana.post('/listas/na-hora', { na_hora: '1', inicio: '1' }); assert.equal(r.headers.get('location'), '/painel');
  const d = await ana.texto('/painel'); assert.doesNotMatch(d, convite); assert.match(d, /Resposta na hora ligada/);
  assert.equal((await ana.post('/listas/na-hora', {})).headers.get('location'), '/listas'); assert.match(await ana.texto('/painel'), convite);
  a.close();
});

test('o logotipo perde a margem branca, um de fundo colorido fica inteiro, e as cores cabem nas caixas', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); const [name, value] = ana.cookie.split('=');
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  const c = await navegador.newContext({ viewport: { width: 1000, height: 800 } }); await c.addCookies([{ name, value, url: a.base }]); const p = await c.newPage(); await p.goto(`${a.base}/loja`);
  const desenho = (fundo, transparente) => p.evaluate(([f, t]) => { const k = Object.assign(document.createElement('canvas'), { width: 600, height: 300 }); const x = k.getContext('2d'); if (!t) { x.fillStyle = f; x.fillRect(0, 0, 600, 300); } x.fillStyle = '#7a1f8a'; x.fillRect(200, 130, 200, 40); return k.toDataURL().split(',')[1]; }, [fundo, transparente]);
  const mandar = async (b64) => { await p.evaluate(() => document.querySelectorAll('[data-previa] img').forEach((i) => i.remove())); await p.setInputFiles('#logo', { name: 'l.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }); await p.waitForFunction(() => document.querySelector('[data-previa] img')?.naturalWidth); return p.evaluate(() => { const i = document.querySelector('[data-previa] img'); return [i.naturalWidth, i.naturalHeight]; }); };
  for (const caso of [await desenho('#fff'), await desenho('', true)]) { const [w, h] = await mandar(caso); assert.ok(w >= 200 && w <= 220 && h >= 40 && h <= 60, `${w} x ${h}`); }
  assert.deepEqual(await mandar(await desenho('#ffd93b')), [512, 256]);
  assert.deepEqual(await mandar(await p.evaluate(() => { const k = Object.assign(document.createElement('canvas'), { width: 300, height: 100 }); const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 100); return k.toDataURL().split(',')[1]; })), [300, 100]);
  for (const width of [320, 360, 390, 600, 768, 900, 1000, 1280]) for (const u of ['/loja', '/']) {
    await p.setViewportSize({ width, height: 800 }); await p.goto(a.base + u);
    for (const cor of await p.locator('.cores label').all()) { await cor.click(); const sobra = await cor.evaluate((l) => l.scrollWidth - l.clientWidth); assert.ok(sobra <= 0, `${await cor.innerText()} em ${u} ${width}: passa ${sobra}px`); }
  }
  await navegador.close(); a.close();
});
