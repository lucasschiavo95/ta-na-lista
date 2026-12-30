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

test('com a política de segurança ligada, os scripts das páginas funcionam', async () => {
  const a = await subir(); const ana = await a.loja();
  for (const escola of ['Colégio Ágape', 'Escola B', 'Escola C', 'Escola D', 'Escola E', 'Escola F', 'Escola G']) { const f = new FormData(); f.set('escola', escola); f.set('turma', '1º ano'); f.set('itens', '1 caderno'); await ana.post('/listas/foto', f); }
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  const p = await navegador.newPage(); const erros = []; p.on('console', (m) => m.type() === 'error' && erros.push(m.text())); p.on('pageerror', (e) => erros.push(e.message));
  // A página inicial é uma amostra do produto: riscar um item refaz os totais.
  await p.goto(a.base); const totais = async () => (await p.locator('[data-total]').allTextContents()).map((v) => v.replace(/\s/g, ' '));
  assert.deepEqual(await totais(), ['R$ 65,10', 'R$ 135,70']); await p.click('text=1 × Lápis de cor'); assert.deepEqual(await totais(), ['R$ 45,20', 'R$ 85,80']);
  await p.click('text=1 × Tesoura'); assert.deepEqual(await totais(), ['R$ 50,10', 'R$ 98,70']);
  await p.goto(`${a.base}/exemplo/`); assert.doesNotMatch(await p.innerText('body'), /foto/i, 'o exemplo não oferece o que não faz'); await p.click('text=Usar uma lista pronta'); await p.waitForSelector('text=Risque o que');
  // Quem escreve o nome na página inicial se vê no exemplo e leva o nome e a cor para a conta. Nome com código vira só texto.
  await p.goto(a.base); await p.fill('#loja', 'Papelaria <b>Sol</b>'); assert.equal(await p.innerText('.celular strong'), 'Papelaria <b>Sol</b>'); await p.check('[value=verde]'); assert.match(await p.getAttribute('.celular', 'class'), /previa celular cor-verde$/);
  await p.click('text=Abrir o exemplo da minha loja'); await p.waitForSelector('#familia.cor-verde'); assert.equal(await p.innerText('#familia .quem'), 'Papelaria <b>Sol</b>'); await p.click('#zerar'); assert.equal(await p.innerText('#familia .quem'), 'Papelaria <b>Sol</b>');
  await p.click('[data-a=exemplo]'); await p.click('[data-a=pedir]'); assert.notEqual(await p.locator('#chegou button').evaluate((b) => getComputedStyle(b).backgroundColor), 'rgba(0, 0, 0, 0)'); await p.click('#chegou >> text=Abrir'); await p.waitForSelector('#loja >> text=Confira os preços e envie'); assert.equal(await p.locator('.chegou').count(), 0);
  await p.click('text=Criar a minha loja'); assert.equal(await p.inputValue('#nome'), 'Papelaria <b>Sol</b>'); await p.fill('#nome', 'Papelaria Sol'); await p.fill('#whatsapp', '(11) 95555-0177'); await p.fill('#email', 'sol@loja.com'); await p.fill('#senha', 'uma senha boa'); await p.click('button:text("Criar conta")');
  // Loja nova: primeiro cadastrar, divulgar só no fim.
  await p.waitForSelector('text=Vamos montar a sua loja'); assert.equal(a.db.lojaPorSlug('papelaria-sol').cor, 'verde'); assert.equal(await p.innerText('.passos .botao'), 'Cadastrar lista'); await p.context().clearCookies();
  // Com muitas escolas aparece a busca, e a foto escolhida é mostrada antes de enviar.
  await p.goto(`${a.base}/l/papelaria-da-ana`); await p.fill('#busca', 'agape'); assert.equal(await p.locator('.divisoria:visible').count(), 1);
  await p.setInputFiles('#fotos', { name: 'lista.png', mimeType: 'image/png', buffer: PNG }); await p.waitForFunction(() => document.querySelector('.visor img')?.naturalWidth > 0);
  if (FOTOS) await p.screenshot({ path: `${FOTOS}/s-busca-e-foto.png`, fullPage: true });
  await p.click('.divisoria:visible summary'); await p.click('button:visible:text-is("1º ano")'); await p.waitForSelector('text=Colégio Ágape, 1º ano');
  await p.goto(`${a.base}/l/papelaria-da-ana`); await p.fill('#texto', '1 caderno'); await p.click('text=Continuar'); await p.waitForSelector('text=1 item encontrado');
  // A loja escolhe a cor e o logotipo, vê a amostra na hora e a família recebe a página nova.
  { const [nome, valor] = ana.cookie.split('='); await p.context().addCookies([{ name: nome, value: valor, url: a.base }]); }
  await p.goto(`${a.base}/loja`); await p.check('[value=rosa]'); assert.match(await p.getAttribute('[data-previa]', 'class'), /cor-rosa/);
  await p.setInputFiles('#logo', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('nada') }); await p.waitForSelector('#logo ~ .erro-campo');
  await p.setInputFiles('#logo', { name: 'a.png', mimeType: 'image/png', buffer: PNG }); await p.waitForSelector('[data-previa] img'); assert.equal(await p.locator('#logo ~ .erro-campo').count(), 0);
  await p.click('text=Salvar a cara da loja'); await p.waitForSelector('text=Dados salvos'); await p.goto(`${a.base}/l/papelaria-da-ana`); assert.ok(await p.evaluate(() => document.body.matches('.cor-rosa') && document.querySelector('.casa img').naturalWidth > 0));
  assert.deepEqual(erros, []);
  await navegador.close(); a.close();
});

test('tropeços de quem usa no celular', async () => {
  const a = await subir(); const ana = await a.loja();
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  const p = await (await navegador.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(8000);
  const naTela = (s) => p.locator(s).evaluate((e) => { const r = e.getBoundingClientRect(); const fixo = document.querySelector('.fixo')?.getBoundingClientRect().top ?? innerHeight; return r.top >= 0 && r.bottom <= Math.min(innerHeight, fixo); });
  await p.goto(`${a.base}/l/${ana.slug}`); await p.fill('#texto', 'oi, quero comprar material'); await p.click('text=Continuar'); await p.waitForSelector('text=Não encontramos material nesse texto');
  await p.fill('#texto', '2 cadernos, 1 estojo, 4 lápis, 1 borracha, 1 tesoura, 2 colas, 1 régua, 1 apontador, 1 agenda e 1 atlas'); await p.click('text=Continuar'); await p.waitForSelector('text=10 itens encontrados');
  // Foi ao WhatsApp e voltou: o que estava riscado continua riscado.
  await p.check('#tenho3'); await p.fill('#familia', 'Carla'); await p.reload(); assert.ok(await p.isChecked('#tenho3')); assert.equal(await p.inputValue('#familia'), 'Carla');
  // Menos e mais mudam a quantidade, que também fica guardada.
  await p.click('[aria-label^="Aumentar"] >> nth=1'); assert.equal(await p.inputValue('[name=qtd1]'), '2'); await p.reload(); assert.equal(await p.inputValue('[name=qtd1]'), '2'); await p.click('[aria-label^="Diminuir"] >> nth=1'); assert.ok(await p.locator('[aria-label^="Diminuir"]').nth(1).isDisabled());
  // Incluir e recarregar não repete o item.
  await p.fill('#extra', '1 flauta doce'); await p.click('text=Incluir'); await p.waitForSelector('text=11 itens encontrados'); await p.reload(); assert.equal(await p.locator('.item').count(), 11);
  assert.ok(await p.isChecked('#tenho3')); assert.equal(await p.inputValue('#familia'), 'Carla');
  assert.equal(await p.innerText('[data-contar]'), 'Pedir orçamento de 10 itens'); await p.check('#tenho4'); assert.equal(await p.innerText('[data-contar]'), 'Pedir orçamento de 9 itens'); await p.uncheck('#tenho4');
  // Telefone sem DDD: o aviso aparece no campo, com ou sem o navegador conferir.
  await p.fill('#whatsapp', '99999-1234'); await p.click('text=Pedir orçamento'); assert.match(await p.locator('#whatsapp').evaluate((c) => c.validationMessage), /DDD/);
  assert.match(await p.innerText('#whatsapp + .erro-campo'), /DDD/); assert.equal(await p.getAttribute('#whatsapp', 'aria-invalid'), 'true');
  await p.fill('#whatsapp', '(11) 99999-1234'); assert.equal(await p.locator('.erro-campo').count(), 0, 'corrigiu, o aviso some'); await p.fill('#whatsapp', '99999-1234');
  await p.locator('#whatsapp').evaluate((c) => c.setCustomValidity('')); await p.click('text=Pedir orçamento'); await p.waitForSelector('[role=alert]'); assert.ok(await naTela('[role=alert]')); assert.ok(await naTela('#whatsapp'));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'whatsapp'); await p.reload(); assert.equal(await p.locator('[role=alert]').count(), 0, 'recarregar não repete o envio');
  await p.fill('#familia', 'Carla'); await p.fill('#whatsapp', '(11) 99999-1234'); await p.click('text=Pedir orçamento'); await p.waitForSelector('text=Recebemos, Carla');
  // A papelaria tenta enviar com preço faltando: o aviso não pode ficar atrás da barra fixa.
  const id = p.url().split('/').at(-1); const [nome, valor] = ana.cookie.split('='); await p.context().addCookies([{ name: nome, value: valor, url: a.base }]);
  await p.goto(`${a.base}/painel/p/${id}`); assert.ok(await p.evaluate(() => { const t = [...document.querySelectorAll('.barra nav a')].map((e) => e.offsetTop); return t.every((y) => y === t[0]); }), 'o menu cabe em uma linha');
  await p.click('text=Enviar orçamento'); await p.waitForSelector('[role=alert]:has-text("Falta o preço")'); assert.ok(await naTela('[role=alert]'));
  // Nenhum texto menor que 13 px, e nenhum alvo de toque com menos de 24 px.
  for (const pagina of ['/', '/criar-conta', '/painel', `/painel/p/${id}`, '/listas', '/precos', '/divulgar', '/plano', '/loja', `/l/${ana.slug}`]) {
    await p.goto(a.base + pagina);
    assert.deepEqual(await p.evaluate(() => { const ruins = []; const visivel = (e) => e.checkVisibility() && !e.closest('[aria-hidden=true], .so-leitor, .miniatura');
      for (const e of document.querySelectorAll('body *')) if (visivel(e) && [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13) ruins.push(`letra: ${e.textContent.slice(0, 30)}`);
      for (const e of document.querySelectorAll('a.botao, button, input:not([type=hidden]), summary, nav a')) { const r = e.getBoundingClientRect(); if (visivel(e) && r.width > 1 && (r.width < 24 || r.height < 24)) ruins.push(`alvo: ${e.outerHTML.slice(0, 60)}`); }
      return ruins; }), [], pagina);
  }
  await p.goto(`${a.base}/painel/p/${id}`);
  // Quem volta à página da loja acha o próprio pedido, e quem faz a lista do outro filho não escreve o nome de novo.
  await p.goto(`${a.base}/l/${ana.slug}`); await p.click('.minhas a'); await p.waitForURL(`**/p/${id}`); await p.goto(`${a.base}/l/${ana.slug}`); await p.fill('#texto', '1 caderno'); await p.click('text=Continuar >> nth=-1'); await p.waitForSelector('text=1 item encontrado');
  assert.equal(await p.inputValue('#familia'), 'Carla'); assert.equal(await p.inputValue('#whatsapp'), '(11) 99999-1234');
  a.db.apagarPedido(p.url().split('/').at(-1)); await p.goto(`${a.base}/l/${ana.slug}`); await p.waitForSelector('.minhas'); assert.equal(await p.locator('.minhas a').count(), 1, 'lista apagada some');
  for (const nome of ['Bia', 'Caio', 'Davi', 'Enzo', 'Flávia', 'Gil', 'Hugo']) await a.pedir(ana.slug, '1 caderno', { familia: nome });
  await p.goto(`${a.base}/painel`); await p.fill('#busca', 'flavia'); assert.equal(await p.locator('.fichas li:visible').count(), 1);
  await p.goto(`${a.base}/painel/p/${id}`);
  // A papelaria reabriu o orçamento enquanto a família confirmava.
  a.db.mudar(id, ['orcar'], (q) => { q.itens.forEach((i) => { i.eco = 100; }); }); a.db.enviar(id, true); await p.goto(`${a.base}/p/${id}`); a.db.mudar(id, ['enviado'], (q) => { q.etapa = 'orcar'; });
  await p.click('text=Confirmar pedido'); await p.waitForSelector('text=O pedido ainda não foi confirmado');
  await navegador.close(); a.close();
});

test('aviso no balcão: aparece em qualquer tela, toca uma vez e o painel se atualiza sozinho', async () => {
  const a = await subir(); const ana = await a.loja();
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  const c = await navegador.newContext({ viewport: { width: 1280, height: 800 } }); const [nome, valor] = ana.cookie.split('='); await c.addCookies([{ name: nome, value: valor, url: a.base }]);
  await c.addInitScript(() => { window.notas = 0; const antigo = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function criar() { window.notas++; return antigo.call(this); }; });
  const erros = []; const abrir = async (u) => { const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => erros.push(e.message)); await p.goto(a.base + u); return p; };
  const olhar = (p) => p.evaluate(() => { dispatchEvent(new Event('online')); }); const notas = (p) => p.evaluate(() => window.notas);
  for (const n of ['Bia', 'Caio', 'Davi', 'Enzo', 'Gil', 'Hugo', 'Iara']) await a.pedir(ana.slug, '1 caderno', { familia: n });
  const p = await abrir('/painel'); await p.waitForTimeout(1200); assert.equal(await p.locator('.chegou').count(), 0, 'o que já está na tela não vira aviso');
  // Sem ligar o som, o aviso é só visual. A busca que a pessoa estava digitando continua.
  await p.fill('#busca', 'jú'); await a.pedir(ana.slug, '2 cadernos', { familia: 'Júlia' }); await olhar(p);
  await p.waitForSelector('.chegou:has-text("Lista nova de Júlia")'); assert.match(await p.title(), /^🔔 Lista nova de Júlia/); assert.equal(await notas(p), 0);
  assert.equal(await p.inputValue('#busca'), 'jú'); assert.equal(await p.evaluate(() => document.activeElement.id), 'busca'); assert.equal(await p.locator('.fichas li:visible').innerText().then((t) => /Júlia/.test(t)), true); assert.match(await p.innerText('h1'), /8 listas/);
  await p.keyboard.press('End'); assert.doesNotMatch(await p.title(), /🔔/); await p.click('[aria-label="Fechar aviso"]'); assert.equal(await p.locator('.chegou').count(), 0);
  // Liga o som: toca na hora, para a pessoa conferir. Depois toca em outra tela da loja, e só em uma das abas.
  await p.check('[data-som]'); await p.waitForFunction(() => window.notas === 3); await p.click('text=Ouvir'); await p.waitForFunction(() => window.notas === 6);
  await p.goto(`${a.base}/precos`); await p.click('h1'); await p.waitForTimeout(1200); const q = await abrir('/listas'); await q.click('h1'); await q.waitForTimeout(1200); assert.equal(await notas(p) + await notas(q), 0);
  await a.pedir(ana.slug, '3 cadernos', { familia: 'Lia' }); await olhar(p); await p.waitForSelector('.chegou:has-text("Lia")'); await olhar(q); await q.waitForSelector('.chegou:has-text("Lia")'); assert.equal(await notas(p) + await notas(q), 3);
  assert.deepEqual(await p.evaluate(`${axe.source}; axe.run().then((r) => r.violations.map((v) => v.id))`), []); await q.close();
  await p.click('.chegou >> text=Abrir'); await p.waitForSelector('text=Lia'); assert.match(p.url(), /painel\/p\//);
  // Muita coisa de uma vez vira um aviso só, e quem saiu da conta fica sabendo que os avisos pararam.
  await p.waitForTimeout(1200); for (const n of ['M', 'N', 'O', 'P']) await a.pedir(ana.slug, '1 caderno', { familia: `${n}aria` }); await olhar(p); await p.waitForSelector('text=4 novidades nos pedidos'); assert.match(await p.innerText('.chegou'), /Maria, Naria, Oaria e mais 1/); assert.equal(await p.locator('.chegou').count(), 1);
  await c.clearCookies(); await olhar(p); await p.waitForSelector('text=Você saiu da conta');
  assert.deepEqual(erros, []); await navegador.close(); a.close();
});
