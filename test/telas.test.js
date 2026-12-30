// Percurso no navegador e acessibilidade de todas as telas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { ADMIN, PNG, subir } from './_apoio.mjs';

const FOTOS = process.env.FOTOS; // pasta para guardar imagens das telas
test('percurso completo no celular e telas no computador', async () => {
  let segurar;
  const a = await subir({ leitor: async () => { await new Promise((ok) => { segurar = ok; }); return { itens: (await import('../src/logica.js')).lerTexto('2 cadernos universitários 96 folhas\n1 lápis de cor 24 cores\n4 lápis preto\n1 tesoura\n1 atlas geográfico\n4 rolos de papel higiênico'), uso: { entrada: 1, saida: 1 } }; } });
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  const erros = [];
  const abrir = async (ctx) => { const p = await ctx.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/400|404/.test(m.text())) erros.push(m.text()); }); p.on('dialog', (d) => d.accept()); return p; };
  const ver = async (p, nome) => {
    await p.addScriptTag({ content: axe.source });
    const r = await p.evaluate(() => axe.run()); // eslint-disable-line no-undef
    assert.deepEqual(r.violations.map((v) => `${nome}: ${v.id} ${v.nodes[0].html.slice(0, 160)} ${v.nodes[0].failureSummary.slice(0, 160)}`), []);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && !e.closest('.so-leitor, svg') && [...e.childNodes].some((c) => { if (c.nodeType !== 3 || !c.data.trim()) return false; const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect().right > Math.min(document.documentElement.clientWidth, e.closest('.resumo, .folha, .etiqueta')?.getBoundingClientRect().right ?? Infinity) + 1; })).map((e) => e.textContent.slice(0, 40))), [], `${nome}: texto cortado na lateral`);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome} passa da largura`);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.folha .soma')].filter((s) => s.getClientRects().length && s.lastElementChild.getBoundingClientRect().right > s.getBoundingClientRect().right + 1).map((s) => s.textContent)), [], `${nome}: valor fora da margem`);
    if (FOTOS) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${FOTOS}/s-${nome}.png` }); }
  };
  // O axe precisa rodar na página, e a política de segurança bloqueia scripts de fora.
  const livre = { bypassCSP: true };
  const cel = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...livre });
  const loja = await abrir(cel); const familia = await abrir(await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...livre }));

  await loja.goto(`${a.base}/`); await ver(loja, 'inicio');
  await loja.click('text=Criar conta grátis'); await ver(loja, 'criar-conta');
  await loja.fill('#nome', 'Papelaria Girassol'); await loja.fill('#whatsapp', '(11) 95555-0100'); await loja.fill('#endereco', 'Rua das Flores, 100'); await loja.fill('#email', 'loja@exemplo.com'); await loja.fill('#senha', 'papelaria123'); await loja.click('main button');
  await ver(loja, 'painel-vazio');
  await loja.goto(`${a.base}/divulgar`); await ver(loja, 'divulgar'); await loja.click('text=Abrir o cartaz'); await ver(loja, 'cartaz');
  assert.ok(await loja.locator('.poster img').evaluate((i) => i.naturalWidth > 0));
  await loja.goto(`${a.base}/painel`);

  await familia.goto(`${a.base}/l/papelaria-girassol`); await ver(familia, 'mandar');
  // Uma foto grande de celular precisa sair menor do navegador.
  const grande = await familia.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 }); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 4000, 3000); x.fillStyle = '#123'; x.font = '160px sans-serif'; ['Material, 4º ano', '2 cadernos universitários', '1 lápis de cor 24 cores', '4 lápis preto', '1 tesoura', '1 atlas geográfico', '4 rolos de papel higiênico'].forEach((t, i) => x.fillText(t, 300, 400 + i * 350)); const b = await new Promise((ok) => { c.toBlob(ok, 'image/png'); }); return [...new Uint8Array(await b.arrayBuffer())]; });
  await familia.setInputFiles('#fotos', { name: 'lista.png', mimeType: 'image/png', buffer: Buffer.from(grande) });
  await familia.waitForFunction(() => document.querySelector('#fotos').files[0]?.type === 'image/jpeg');
  await familia.click('text=Ler a minha lista'); await familia.waitForSelector('text=Lendo a sua lista'); await ver(familia, 'lendo');
  segurar(); await familia.waitForSelector('text=6 itens encontrados'); await ver(familia, 'conferir');
  await familia.check('#tenho5'); await familia.fill('#extra', '1 tablado de xadrez'); await familia.click('text=Incluir'); await familia.waitForSelector('text=7 itens');
  assert.ok(await familia.isChecked('#tenho5'));
  await familia.fill('#familia', 'Carla'); await familia.fill('#whatsapp', '11955550101'); await familia.click('text=Pedir orçamento'); await familia.waitForSelector('text=Recebemos, Carla'); await ver(familia, 'recebemos');

  await loja.reload(); await ver(loja, 'painel'); await loja.click('text=Carla'); await loja.waitForSelector('text=Lista original'); await ver(loja, 'orcar');
  const precos = [['13,90', '27,90'], ['19,90', '49,90'], ['0,90', '2,50'], ['4,90', '14,90'], ['39,90', ''], null, ['25', '40']];
  for (const [i, par] of precos.entries()) if (par) { await loja.fill(`[name=eco${i}]`, par[0]); await loja.fill(`[name=comp${i}]`, par[1]); }
  assert.match(await loja.textContent('[data-totais]'), /R\$\s121,10.*R\$\s210,50/);
  await loja.focus('[name=eco0]'); await loja.keyboard.press('Enter'); assert.equal(await loja.evaluate(() => document.activeElement.name), 'comp0');
  await loja.click('text=Enviar orçamento'); await loja.waitForSelector('text=Agora avise a família'); await ver(loja, 'enviado');

  // A página também se recarrega sozinha enquanto espera: se as duas coincidirem, vale a tela que aparece.
  await familia.reload().catch(() => {}); await familia.waitForSelector('text=Seu orçamento ficou pronto'); await familia.waitForLoadState(); await ver(familia, 'orcamento');
  assert.match(await familia.textContent('[data-total]'), /121,10/);
  await familia.click('[data-todos=comp]'); assert.match(await familia.textContent('[data-total]'), /210,50/); assert.equal(await familia.getAttribute('[data-todos=comp]', 'aria-pressed'), 'true');
  await familia.check('[name=opcao1][value=eco]'); assert.match(await familia.textContent('[data-total]'), /180,50/);
  if (FOTOS) { await familia.evaluate(() => scrollTo(0, 0)); await familia.screenshot({ path: `${FOTOS}/s-orcamento.png` }); }
  await familia.click('text=Confirmar pedido'); await familia.waitForSelector('text=Pedido confirmado'); assert.match(await familia.textContent('main'), /180,50/); await ver(familia, 'confirmado');

  await loja.goto(`${a.base}/painel`); await loja.click('text=Carla'); await loja.waitForSelector('text=Separe o material'); await ver(loja, 'separar');
  for (const c of await loja.locator('[name^=sep]').all()) await c.check();
  await loja.click('text=Está tudo separado'); await loja.waitForSelector('text=Pronto para retirar'); await ver(loja, 'pronto');
  await familia.reload().catch(() => {}); await familia.waitForSelector('text=Pode vir buscar'); await familia.waitForLoadState(); await ver(familia, 'buscar');
  for (const p of ['precos', 'plano', 'loja']) { await loja.goto(`${a.base}/${p}`); await ver(loja, p); }
  await loja.goto(`${a.base}/precos`); await loja.fill('#busca', 'tesou'); assert.equal(await loja.locator('[data-nome]:visible').count(), 1);
  await loja.goto(`${a.base}/plano`); await loja.click('text=Pagar com Pix'); await loja.waitForSelector('text=Esperando o pagamento'); await ver(loja, 'pix');
  a.pix.status = 'PAID'; await loja.waitForSelector('text=Está tudo pago', { timeout: 12_000 });

  // A lista vira de escola, e a família seguinte recebe o orçamento sem esperar a loja.
  await a.pedir('papelaria-girassol', '2 cadernos universitários 96 folhas\n1 tesoura\n1 globo terrestre'); await loja.goto(`${a.base}/painel`); await loja.click('.fichas a'); await loja.click('text=Guardar como lista de escola'); await loja.fill('#escola', 'Colégio Modelo'); await loja.fill('#turma', '4º ano'); await loja.click('button:has-text("Guardar lista")');
  await loja.waitForSelector('text=1 item está sem preço'); await ver(loja, 'lista'); await loja.fill('[name=eco2]', '59,90'); await loja.click('text=Salvar lista'); await loja.waitForSelector('text=Todos os itens têm preço');
  await loja.click('text=Voltar às listas'); await loja.check('[name=na_hora]'); await loja.click('.chave ~ button'); await ver(loja, 'listas'); assert.ok(await loja.isChecked('[name=na_hora]'));
  await familia.goto(`${a.base}/l/papelaria-girassol`); await familia.waitForSelector('.minhas:has-text("Pode buscar")'); await ver(familia, 'escolher-escola');
  await familia.goto(`${a.base}/l/papelaria-girassol/t/colegio-modelo-4-ano`); await ver(familia, 'turma'); await familia.click('text=Começar a minha lista'); await familia.waitForSelector('text=Colégio Modelo, 4º ano');
  await familia.fill('#familia', 'Dora'); await familia.fill('#whatsapp', '11955550103'); await familia.click('text=Pedir orçamento'); await familia.waitForSelector('text=Seu orçamento ficou pronto'); assert.match(await familia.textContent('[data-total]'), /92,60/); await ver(familia, 'na-hora');
  // A papelaria cadastra outra turma por foto, confere com a imagem do lado e completa os preços de uma vez.
  await loja.goto(`${a.base}/listas`); await loja.click('text=Cadastrar uma lista'); await loja.fill('#escola', 'Colégio Modelo'); await loja.fill('#turma', '5º ano'); await loja.setInputFiles('#fotos', { name: 'lista.png', mimeType: 'image/png', buffer: PNG }); await loja.click('button:text-is("Cadastrar lista")');
  await loja.waitForSelector('text=Fotos em leitura'); await ver(loja, 'foto-lendo'); segurar(); await a.fila.vazia(); await loja.goto(`${a.base}/listas`); assert.equal(await loja.inputValue('#escola'), ''); await loja.click('text=5º ano'); await loja.waitForSelector('text=Lista original'); await ver(loja, 'lista-foto');
  await loja.goto(`${a.base}/listas`); await loja.click('text=Cadastrar uma lista'); await loja.fill('#escola', 'Escola Azul'); await loja.fill('#turma', '1º ano'); await loja.fill('#itens', '1 ábaco\n1 lupa'); await loja.click('button:text-is("Cadastrar lista")'); await loja.goto(`${a.base}/listas/precos`); await loja.click('text=Pedir os preços pelo WhatsApp'); await ver(loja, 'faltam');
  // Lista nova enquanto o painel está aberto; telas largas, estreitas e escuras.
  const cookies = await cel.cookies();
  const pc = await navegador.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ...livre }); await pc.addCookies(cookies);
  const mesa = await abrir(pc); await mesa.goto(`${a.base}/`); await ver(mesa, 'inicio-pc');
  const { id } = await a.mandar('papelaria-girassol', '1 caderno'); await a.visita.post(`/p/${id}/pedir`, { familia: 'Bruno', whatsapp: '11955550102' });
  for (const [ctx, tag] of [[{ viewport: { width: 320, height: 640 } }, 'estreito'], [{ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' }, 'escuro']]) {
    const c = await navegador.newContext({ ...ctx, ...livre }); await c.addCookies(cookies); const p = await abrir(c);
    for (const u of ['/', '/exemplo/', '/entrar', '/painel', `/painel/p/${id}`, '/precos', '/listas', '/listas/precos', '/l/papelaria-girassol', '/l/papelaria-girassol/t/colegio-modelo-4-ano', `/p/${id}`, '/privacidade', '/termos']) { await p.goto(a.base + u); await ver(p, `${tag}${u.replaceAll('/', '-').slice(0, 14)}`); }
    await c.close();
  }
  // Todas as cores que a loja pode escolher têm contraste, no claro e no escuro.
  await Promise.all(['light', 'dark'].map(async (colorScheme) => {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, colorScheme, ...livre }); await c.addCookies(cookies); const p = await abrir(c);
    for (const cor of ['azul', 'verde', 'petroleo', 'roxo', 'rosa', 'grafite']) { a.db.mudarCor(a.db.lojaPorSlug('papelaria-girassol').id, cor); for (const u of ['/l/papelaria-girassol', `/p/${id}`, '/loja']) { await p.goto(a.base + u); await ver(p, `${colorScheme}-${cor}${u.slice(0, 5).replaceAll('/', '-')}`); } }
    await c.close();
  }));
  const adm = await navegador.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: ADMIN, ...livre }); const pa = await abrir(adm); await pa.goto(`${a.base}/admin`); await pa.click('text=Montar uma papelaria nova'); await ver(pa, 'admin');
  assert.deepEqual(erros, []);
  await navegador.close(); a.close();
});
