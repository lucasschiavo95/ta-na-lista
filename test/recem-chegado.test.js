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

test('item que a loja não vende não trava a lista, e a família fica sabendo', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Escola Sol | 3º ano\n2 lápis pretos\n1 estojo\n1 livro de inglês Happy Kids 3' });
  assert.match(await ana.texto('/painel'), /Agora, os preços/); assert.doesNotMatch(await ana.texto('/painel'), /Pronto para receber/);
  const livro = a.db.listas(ana.id)[0].itens.find((i) => /ingl/.test(i.nome)).codigo; assert.match(await ana.texto('/listas/precos'), /Não vendo/);
  const meio = (await ana.post('/listas/precos', { 'eco:lapis-preto': '1,50' })).headers.get('location'); assert.equal(meio, '/listas/precos?salvo'); assert.match(await ana.texto(meio), /Continue quando quiser/);
  const fim = (await ana.post('/listas/precos', { 'eco:estojo': '14,90', [`falta:${livro}`]: '1' })).headers.get('location'); assert.equal(fim, '/listas?precos');
  const tela = await ana.texto(fim); assert.match(tela, /A lista está pronta/); assert.match(tela, /href="#na-hora"/); assert.match(await ana.texto('/painel'), /Pronto para receber listas/);
  await ana.post('/listas/na-hora', { na_hora: '1' }); assert.match(await ana.texto(fim), /Mandar o link para as famílias/);
  assert.match(await ana.texto('/precos'), new RegExp(`name="falta:${livro}" value="1" checked`), 'dá para desfazer em Preços'); a.close();
});

test('em Preços, os produtos sem uso ficam guardados, e a loja vazia vê todos', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); assert.match(await ana.texto('/precos'), /<details class="antigos" open><summary>Todos os produtos/);
  await ana.post('/listas', { varias: '# Escola Sol | 3º ano\n1 estojo' }); const t = await ana.texto('/precos'); const [antes, depois] = t.split('<details class="antigos"');
  assert.match(antes, /eco:estojo"/); assert.doesNotMatch(antes, /eco:tesoura"/); assert.match(depois, /sem preço<\/summary>/); assert.match(depois, /eco:tesoura"/); a.close();
});

test('loja com um preço só: a família vê um total, e não duas opções iguais', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Escola Sol | 3º ano\n2 lápis pretos\n1 estojo' }); await ana.post('/listas/precos', { 'eco:lapis-preto': '1,50', 'eco:estojo': '10' }); await ana.post('/listas/na-hora', { na_hora: '1' });
  const pedir = async () => { const onde = (await ana.post('/balcao/lista', { lista: a.db.listas(ana.id)[0].id })).headers.get('location'); await ana.post(onde, { familia: 'Rui' }); return onde.split('/').at(-1); };
  const id = await pedir(); const t = await a.visita.texto(`/p/${id}`); assert.match(t, /Total<strong>R\$\s13,00/); assert.doesNotMatch(t, /data-todos|Escolha uma opção/); const papel = await ana.texto(`/painel/p/${id}/papel`); assert.doesNotMatch(papel, /Completo/); assert.match(papel, /13,00/);
  assert.equal((await a.visita.post(`/p/${id}/confirmar`, { versao: a.db.pedido(id).enviado_em })).status, 303); assert.equal(a.db.pedido(id).etapa, 'separar'); assert.match(await ana.texto('/painel'), /1 pedido para separar/);
  await ana.post('/precos', { 'eco:estojo': '10', 'comp:estojo': '30' }); const dois = await a.visita.texto(`/p/${await pedir()}`); assert.equal((dois.match(/data-todos/g) ?? []).length, 2); assert.match(dois, /Escolha uma opção/); a.close();
});
