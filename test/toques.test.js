// Toques, avisos e telas da papelaria no navegador. Separado do percurso completo para os dois rodarem ao mesmo tempo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { ADMIN, PNG, subir } from './_apoio.mjs';

const FOTOS = process.env.FOTOS; // pasta para guardar imagens das telas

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
  await p.bringToFront(); await p.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished))); // surgindo, o aviso ainda está meio transparente
  assert.deepEqual(await p.evaluate(`${axe.source}; axe.run().then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].html.slice(0, 160) + v.nodes[0].failureSummary.slice(0, 260)))`), []); await q.close();
  await p.click('.chegou >> text=Abrir'); await p.waitForSelector('text=Lia'); assert.match(p.url(), /painel\/p\//);
  // Muita coisa de uma vez vira um aviso só, e quem saiu da conta fica sabendo que os avisos pararam.
  await p.waitForTimeout(1200); for (const n of ['M', 'N', 'O', 'P']) await a.pedir(ana.slug, '1 caderno', { familia: `${n}aria` }); await olhar(p); await p.waitForSelector('text=4 novidades nos pedidos'); assert.match(await p.innerText('.chegou'), /Maria, Naria, Oaria e mais 1/); assert.equal(await p.locator('.chegou').count(), 1);
  await c.clearCookies(); await olhar(p); await p.waitForSelector('text=Você saiu da conta');
  assert.deepEqual(erros, []); await navegador.close(); a.close();
});

test('em falta, soma dos itens e cópia de lista: legíveis e dentro da tela, do celular pequeno ao computador', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n1 estojo' });
  const l = a.db.listas(ana.id)[0]; await ana.post('/precos', { ...Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, '10'], [`comp:${i.codigo}`, '20']])), [`falta:${l.itens[1].codigo}`]: '1' }); await ana.post('/listas/na-hora', { na_hora: '1' });
  const comecar = async () => (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location'); const rascunho = await comecar();
  for (const familia of ['Carla', 'Marcos']) { const p = await comecar(); await a.visita.post(`${p}/pedir`, { familia, whatsapp: '11 95555-0101' }); await a.visita.post(`${p}/confirmar`, { versao: String(a.db.pedido(p.slice(3)).enviado_em) }); }
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  await Promise.all([[320, 'dark'], [390, 'light'], [1280, 'light']].map(async ([width, colorScheme]) => {
    const p = await (await navegador.newContext({ viewport: { width, height: 844 }, colorScheme, bypassCSP: true, extraHTTPHeaders: { cookie: ana.cookie } })).newPage(); p.on('dialog', (d) => d.accept());
    for (const u of ['/precos', '/painel', '/painel/itens', `/listas/${l.id}`, rascunho]) {
      await p.goto(a.base + u); await p.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); await p.addScriptTag({ content: axe.source });
      assert.deepEqual((await p.evaluate(() => axe.run())).violations.map((v) => `${u} ${width}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`), []); // eslint-disable-line no-undef
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u} passa da largura em ${width}`);
    }
  }));
  // O caminho com os dedos: marcar em falta, salvar e ver a família avisada.
  const cel = await navegador.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const [name, value] = ana.cookie.split('='); await cel.addCookies([{ name, value, url: a.base }]); const p = await cel.newPage();
  await p.goto(`${a.base}/precos`); await p.fill('#busca', 'estojo'); await p.locator('.precos:visible label.acabou').first().tap(); await p.click('text=Salvar preços'); await p.waitForURL(/salvo/);
  assert.equal(a.db.precos(ana.id)[l.itens[2].codigo].falta, true); assert.equal(a.db.precos(ana.id)[l.itens[1].codigo].falta, true, 'a busca não desmarca o que está escondido');
  await p.goto(a.base + rascunho); assert.equal(await p.locator('text=Em falta na papelaria agora').count(), 2);
  await navegador.close(); a.close();
});

test('administração no celular: criar, trazer listas, montar, voltar e entregar', async () => {
  const a = await subir({ leitor: null }); await a.visita.post('/admin/listas', { varias: '# Colégio A | 1º ano\n1 tesoura\n# Colégio A | 2º ano\n1 cola' }, ADMIN);
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const erros = [];
  const novo = async (o) => { const p = await (await navegador.newContext({ viewport: { width: 390, height: 844 }, ...o })).newPage(); p.on('pageerror', (e) => erros.push(e.message)); return p; };
  const p = await novo({ httpCredentials: { username: 'admin', password: 'senha-bem-comprida' }, hasTouch: true, isMobile: true }); const perguntas = []; p.on('dialog', (d) => { perguntas.push(d.message()); d.accept(); });
  await p.goto(`${a.base}/admin`); await p.fill('#nome', 'Papelaria Girassol'); await p.fill('#whatsapp', '11 95555-0100'); await p.tap('text=Criar e montar'); await p.waitForSelector('h1:has-text("Papelaria Girassol")'); const loja = p.url();
  await p.tap('text=2 turmas'); await p.tap('text=Trazer para a loja'); await p.waitForSelector('text=2 listas entraram na loja');
  await p.tap('text=Preencher preços'); await p.waitForURL(/listas\/precos/); for (const c of await p.locator('input[name^="eco:"]').all()) await c.fill('5,00'); await p.tap('text=Salvar preços'); await p.waitForURL(/\/listas$/);
  await p.tap('text=Voltar à montagem'); await p.waitForURL(loja); await p.waitForSelector('text=As listas têm todos os preços');
  await p.tap('text=Liberar o plano'); await p.waitForSelector('text=Plano liberado por você'); assert.match(perguntas[0], /Liberar o plano/);
  await p.tap('text=Criar link de entrega'); const mensagem = await p.inputValue('#copia'); await p.waitForURL(loja); // recarregar não cria outro link
 
  const dona = await novo(); await dona.goto(mensagem.match(/http\S+/)[0]); await dona.fill('#email', 'dona@loja.com'); await dona.fill('#senha', 'senha só da loja'); await dona.click('text=Salvar senha'); await dona.waitForURL(/painel/); assert.equal(await dona.locator('.montando').count(), 0);
  await p.goto(`${a.base}/admin`); assert.equal(await p.locator('text=Em montagem').count(), 0); assert.equal(await p.locator('h2:has-text("Com a papelaria")').count(), 1);
  // Sem o e-mail, a pessoa vê as telas em todas as larguras.
  const outra = (await a.visita.post('/admin/nova', { nome: 'Papelaria e Livraria Nossa Senhora da Conceição', whatsapp: '11955550100' }, ADMIN)).headers.get('location'); await a.visita.post(`${outra}/listas`, { escola: 'Colégio A' }, ADMIN);
  const cookie = (await a.visita.post(`${outra}/montar`, {}, ADMIN)).headers.get('set-cookie').split(';')[0]; const senha = (await (await a.visita.post(`${outra}/redefinir`, {}, ADMIN)).text()).match(/\/redefinir\/[\w-]+/)[0];
  await Promise.all([[320, 'dark'], [390, 'light'], [1280, 'light']].map(async ([width, colorScheme]) => {
    const t = await novo({ viewport: { width, height: 844 }, colorScheme, bypassCSP: true, extraHTTPHeaders: { ...ADMIN, cookie } });
    for (const u of ['/admin', outra, loja.replace(a.base, ''), '/admin/listas', '/listas', '/loja', senha]) {
      await t.goto(a.base + u); await t.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); await t.addScriptTag({ content: axe.source });
      assert.deepEqual((await t.evaluate(() => axe.run())).violations.map((v) => `${u} ${width}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`), []); // eslint-disable-line no-undef
      assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u} passa da largura em ${width}`);
    }
  }));
  assert.deepEqual(erros, []); await navegador.close(); a.close();
});

test('balcão no celular: riscar, ver as opções, fechar, e o próximo cliente começa em branco', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n1 mochila' }); const [l] = a.db.listas(ana.id);
  await ana.post('/precos', Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, '1.234,50'], [`comp:${i.codigo}`, '2.345,60']])));
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const erros = []; const [name, value] = ana.cookie.split('=');
  const novo = async (o) => { const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, ...o }); await c.addCookies([{ name, value, url: a.base }]); const p = await c.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('dialog', (d) => d.accept()); return p; };
  const p = await novo({ hasTouch: true, isMobile: true }); await p.goto(`${a.base}/painel`); await p.tap('text=Atender no balcão'); await p.tap('button[name=lista]'); await p.waitForURL(/balcao\/./);
  await p.waitForSelector('text=Ver o orçamento de 3 itens'); await p.locator('.item label').nth(1).tap(); await p.locator('[aria-label^="Aumentar"]').first().tap(); await p.fill('#familia', 'Dona Lúcia'); await p.fill('#whatsapp', '11 95555-0101'); await p.tap('text=Ver o orçamento de 2 itens');
  await p.waitForSelector('h1:has-text("Orçamento de Dona Lúcia")'); const id = p.url().split('/').at(-1); await p.tap('[data-todos=comp]'); await p.waitForSelector('[data-total] strong:has-text("9.382,40")');
  const papel = await novo(); await papel.goto(`${a.base}/painel/p/${id}/papel`); assert.equal(await papel.locator('[data-imprimir]').isVisible(), true); await papel.emulateMedia({ media: 'print' }); assert.equal(await papel.locator('[data-imprimir]').isVisible(), false); assert.equal(await papel.locator('.confirme img').isVisible(), true);
  await p.tap('text=Fechar pedido'); await p.waitForSelector('text=Já entreguei'); assert.deepEqual(a.db.pedido(id).itens.filter((i) => !i.tenho).map((i) => [i.qtd, i.opcao]), [[3, 'comp'], [1, 'comp']]);
  await p.goto(`${a.base}/balcao`); await p.tap('button[name=lista]'); await p.waitForURL(/balcao\/./); await p.waitForSelector('text=Ver o orçamento de 3 itens'); assert.deepEqual([await p.inputValue('#familia'), await p.inputValue('#whatsapp')], ['', ''], 'os dados de um cliente não passam para o outro');
  const rascunho = p.url().replace(a.base, ''); const outro = (await ana.post('/balcao/lista', { lista: l.id })).headers.get('location'); await ana.post(outro, { familia: 'Rui' }); const aberto = `/painel/p/${outro.split('/').at(-1)}`;
  await Promise.all([[320, 'dark'], [390, 'light'], [1280, 'light']].map(async ([width, colorScheme]) => {
    const t = await novo({ viewport: { width, height: 844 }, colorScheme, bypassCSP: true });
    for (const u of ['/balcao', rascunho, aberto, `${aberto}/papel`, `${aberto}/fechar`, `/painel/p/${id}`]) {
      await t.goto(a.base + u); await t.addScriptTag({ content: axe.source });
      assert.deepEqual((await t.evaluate(() => axe.run())).violations.map((v) => `${u} ${width}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`), []); // eslint-disable-line no-undef
      assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u} passa da largura em ${width}`);
    }
  }));
  assert.deepEqual(erros, []); await navegador.close(); a.close();
});

test('exemplo público: o balcão funciona junto com o lado da família, sem misturar os dois', async () => {
  const a = await subir({ leitor: null }); const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const erros = [];
  await Promise.all([[320, 'dark'], [390, 'light'], [1280, 'light']].map(async ([width, colorScheme]) => {
    const p = await (await navegador.newContext({ viewport: { width, height: 844 }, colorScheme, bypassCSP: true })).newPage(); p.on('pageerror', (e) => erros.push(e.message)); const L = p.locator('#loja');
    const conferir = async (onde) => { await p.evaluate(axe.source); assert.deepEqual((await p.evaluate(() => axe.run())).violations.map((v) => `${onde} ${width}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`), []); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${onde} ${width}`); }; // eslint-disable-line no-undef
    await p.goto(`${a.base}/exemplo/?loja=Papelaria%20Sol&cor=verde`); await p.click('#familia [data-a=escola][data-x="0"]'); if (width < 820) await p.click('[data-lado=loja]');
    await L.getByText('Atender no balcão').click(); await conferir('turma'); await L.locator('[data-a=balcao-turma][data-x="1"]').click(); await L.getByText('O que o cliente já tem?').waitFor();
    await L.locator('[data-tenho="0"]').check(); await L.locator('[data-a=mais][data-x="1"]').click(); await L.locator('[data-nome]').fill('Dona Lúcia'); await conferir('riscar');
    assert.equal(await p.locator('#familia [data-tenho]:checked').count(), 0, 'riscar no balcão não risca a lista da família');
    await L.getByText(/Ver o orçamento de 5 itens/).click(); await L.getByText('Orçamento de Dona Lúcia').waitFor(); const total = () => L.locator('.lado strong').innerText(); const antes = await total(); await L.locator('[data-o=comp].opcao').click(); assert.notEqual(await total(), antes); await conferir('opcoes');
    await L.getByText('Fechar pedido').click(); await L.getByText('Separe o material').waitFor(); assert.equal(await p.locator('#chegou .chegou').count(), 0, 'a loja não é avisada do que ela mesma fez');
    await L.getByText('Voltar aos pedidos').click(); assert.equal(await L.locator('.fichas .separar:has-text("Dona Lúcia")').count(), 1);
    // Lista digitada, com um item sem preço; e um atendimento largado no meio não vira pedido.
    await L.getByText('Atender no balcão').click(); await L.getByText('Continuar').click(); await L.getByText('Não encontramos material').waitFor(); await L.locator('#textob').fill('1 tesoura\n1 globo terrestre'); await L.getByText('Continuar').click();
    await L.getByText(/Ver o orçamento de/).click(); await L.getByText('1 item sem preço').waitFor(); await L.locator('.sem input').first().fill('80'); await L.getByText('Ver o orçamento').click(); await L.getByText('Orçamento de Cliente do balcão').waitFor(); await L.getByText('Voltar aos pedidos').click();
    const quantos = await L.locator('.fichas li').count(); await L.getByText('Atender no balcão').click(); await L.locator('[data-a=balcao-turma]').first().click(); await L.getByText('Voltar aos pedidos').click(); assert.equal(await L.locator('.fichas li').count(), quantos);
    if (width < 820) await p.click('[data-lado=familia]'); await p.locator('#familia [data-a=pedir]').click(); await p.getByText('Seu orçamento ficou pronto').waitFor();
  }));
  assert.deepEqual(erros, []); await navegador.close(); a.close();
});
