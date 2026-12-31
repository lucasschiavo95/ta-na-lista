import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { lerTexto } from '../src/logica.js';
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

test('preço que não dá para entender não vira outro preço, e não apaga o que já valia', async () => {
  const { precoValido } = await import('../src/logica.js');
  for (const v of ['', '12', '12,9', '12.90', 'R$ 12,90', 'r$12,90', '1.234,50', ' 7 ', '349,90']) assert.equal(precoValido(v), true, v);
  for (const v of ['doze reais', '1O,90', '-5', '0', '0,00', '12,999', '1.234', '12,90 cada', '10/20', '999999']) assert.equal(precoValido(v), false, v);
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Escola Sol | 3º ano\n2 lápis pretos\n1 estojo' });
  const onde = (await ana.post('/listas/precos', { 'eco:estojo': '1O,90', 'eco:lapis-preto': '1,50' })).headers.get('location'); assert.equal(onde, '/listas/precos?salvo&confira=1'); const t = await ana.texto(onde); assert.match(t, /1 preço não foi entendido/); assert.match(t, /Só mais 1 item/); assert.doesNotMatch(t, /Continue quando quiser/);
  assert.equal(a.db.precos(ana.id).estojo.eco, null); await ana.post('/precos', { 'eco:estojo': '10,90', 'comp:estojo': '' });
  const dois = (await ana.post('/precos', { 'eco:estojo': 'dez', 'comp:estojo': '30' })).headers.get('location'); assert.equal(dois, '/precos?salvo&confira=1'); assert.match(await ana.texto(dois), /ficou como estava/); assert.deepEqual([a.db.precos(ana.id).estojo.eco, a.db.precos(ana.id).estojo.comp], [1090, 3000]);
  await ana.post('/precos', { 'eco:estojo': '', 'comp:estojo': '30' }); assert.equal(a.db.precos(ana.id).estojo.eco, null, 'apagar o campo ainda apaga o preço'); a.close();
});

test('na tela: o preço errado é avisado ao lado, o e-mail sem final também, e o botão conta só o que a loja tem', async () => {
  const a = await subir({ leitor: null, payments: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Escola Sol | 3º ano\n2 lápis pretos\n1 estojo\n1 livro de inglês Happy Kids 3' });
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  try {
    const c = await navegador.newContext({ viewport: { width: 320, height: 640 } }); const i = ana.cookie.indexOf('='); await c.addCookies([{ name: ana.cookie.slice(0, i), value: ana.cookie.slice(i + 1), url: a.base }]); const p = await c.newPage(); p.setDefaultTimeout(8000);
    await p.goto(`${a.base}/listas/precos`); const estojo = p.locator('[name="eco:estojo"]'); await estojo.fill('1O,90'); await p.fill('[name="eco:lapis-preto"]', '1,50'); await p.locator('[name^="falta:"]').last().check(); await p.click('text=Salvar preços');
    await p.locator('.erro-campo', { hasText: 'Escreva só o número' }).waitFor(); assert.match(p.url(), /precos$/, 'não enviou'); assert.equal(await estojo.getAttribute('aria-invalid'), 'true'); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);
    await estojo.fill('10,90'); assert.equal(await p.locator('.erro-campo').count(), 0); await p.click('text=Salvar preços'); await p.waitForURL(/listas\?precos$/); assert.equal(a.db.precos(ana.id).estojo.eco, 1090);
    await ana.post('/listas/na-hora', { na_hora: '1' }); const f = await (await navegador.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await f.goto(`${a.base}/l/${ana.slug}`); await f.click('button:has-text("3º ano")'); await f.locator('text=Pedir orçamento de 2 itens').waitFor(); await f.locator('text=Com item a mais, a papelaria confere').waitFor();
    await f.goto(`${a.base}/criar-conta`); await f.fill('[name=email]', 'neide@gmail'); await f.fill('[name=nome]', 'Neide'); await f.locator('.erro-campo', { hasText: 'Faltou o final' }).waitFor(); await f.fill('[name=email]', 'neide@gmail.con'); await f.locator('.erro-campo', { hasText: 'gmail.con' }).waitFor(); await f.fill('[name=email]', 'neide@loja.com.br'); assert.equal(await f.locator('.erro-campo').count(), 0);
  } finally { await navegador.close(); a.close(); }
});

test('duas pessoas com o mesmo link: quem confirma depois fica sabendo que a escolha não entrou', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); await ana.post('/precos', { 'eco:estojo': '10', 'comp:estojo': '30' }); const id = await a.pedir(ana.slug, '1 estojo'); await ana.post(`/painel/p/${id}/enviar`, { eco0: '10', comp0: '30', acao: 'enviar' }); const versao = a.db.pedido(id).enviado_em;
  assert.equal((await a.visita.post(`/p/${id}/confirmar`, { versao, opcao0: 'eco' })).status, 303); assert.equal((await a.visita.post(`/p/${id}/confirmar`, { versao, opcao0: 'eco' })).status, 303, 'toque repetido não assusta');
  const r = await a.visita.post(`/p/${id}/confirmar`, { versao, opcao0: 'comp' }); assert.equal(r.status, 409); const html = await r.text(); assert.match(html, /A escolha que você fez agora não entrou/); assert.match(html, /10,00/); assert.equal(a.db.pedido(id).itens[0].opcao, 'eco'); a.close();
});

test('Enter no WhatsApp pede o orçamento, e na quantidade só termina de digitar', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const { id } = await a.mandar(ana.slug, '2 cadernos\n1 estojo'); const b = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  for (const javaScriptEnabled of [true, false]) {
    const outro = javaScriptEnabled ? id : (await a.mandar(ana.slug, '2 cadernos\n1 estojo')).id; const p = await (await b.newContext({ javaScriptEnabled })).newPage(); p.setDefaultTimeout(5000); await p.goto(`${a.base}/p/${outro}`); await p.fill('#familia', 'Cláudio'); await p.fill('#whatsapp', '11 95555-0155');
    if (javaScriptEnabled) { await p.locator('input.qtd').first().fill('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); assert.equal(a.db.pedido(outro).etapa, 'revisando'); }
    await p.focus('#whatsapp'); await p.keyboard.press('Enter'); await p.getByText('Recebemos, Cláudio').waitFor(); assert.equal(a.db.pedido(outro).itens[0].qtd, javaScriptEnabled ? 3 : 2);
  }
  await b.close(); a.close();
});

test('"lápis de cor (24)" é uma caixa de 24 cores, e o painel lembra quem falta avisar', async () => {
  const de = (t) => lerTexto(t).map((i) => [i.qtd, i.codigo]); assert.deepEqual(de('lapis de cor (24)\ngiz de cera - 12\ncaneta azul (2)\n3 lápis de cor (24)\nlápis preto (12)'), [[1, 'lapis-cor-24'], [1, 'giz-cera-12'], [2, 'caneta-azul'], [3, 'lapis-cor-24'], [12, 'lapis-preto']]);
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const id = await a.pedir(ana.slug, '1 estojo'); await ana.post(`/painel/p/${id}/enviar`, { eco0: '10', acao: 'enviar' }); assert.match(await ana.texto('/painel'), /<h1>1 família para avisar/); await ana.post(`/painel/p/${id}/avisei`, {}, { accept: 'application/json' }); assert.match(await ana.texto('/painel'), /<h1>Tudo orçado/); a.close();
});
