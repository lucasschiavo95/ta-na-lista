// Balcão e painel no navegador: tocar, imprimir, lembrar. Separado de toques.test.js para rodar em paralelo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { subir } from './_apoio.mjs';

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

test('painel: o lembrete fica anotado, a busca abre os recolhidos, e as telas passam na conferência', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura' }); const [l] = a.db.listas(ana.id); await ana.post('/precos', Object.fromEntries(l.itens.map((i) => [`eco:${i.codigo}`, '10']))); a.db.liberarPlano(ana.id, Date.now() + 1e10);
  const pedir = async (familia, dias = 0) => { const id = (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia, whatsapp: '11 95555-0101' }); await ana.post(`/painel/p/${id}/enviar`, { acao: 'enviar' }); if (dias) a.db.mudar(id, ['enviado'], (p) => { p.enviado_em -= dias * 86_400_000; }); return id; };
  const id = await pedir('Carla'); await pedir('Marcos', 4); const velho = await pedir('Renata', 7); const devolta = await pedir('Paulo', 7); await a.visita.post(`/p/${devolta}/renovar`);
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const erros = []; const [name, value] = ana.cookie.split('=');
  const novo = async (o) => { const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, ...o }); await c.addCookies([{ name, value, url: a.base }]); await c.route('https://wa.me/**', (r) => r.fulfill({ body: 'ok' })); const p = await c.newPage(); p.on('pageerror', (e) => erros.push(e.message)); return p; };
  await Promise.all([[320, 'dark'], [390, 'light'], [1280, 'light']].map(async ([width, colorScheme]) => {
    const t = await novo({ viewport: { width, height: 844 }, colorScheme, bypassCSP: true });
    for (const u of ['/painel', `/painel/p/${id}`, `/painel/p/${velho}`, `/painel/p/${devolta}`, `/p/${velho}`]) {
      await t.goto(a.base + u); await t.evaluate(() => { for (const d of document.querySelectorAll('.antigos')) d.open = true; }); await t.addScriptTag({ content: axe.source });
      assert.deepEqual((await t.evaluate(() => axe.run())).violations.map((v) => `${u} ${width}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`), []); // eslint-disable-line no-undef
      assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u} passa da largura em ${width}`);
      if (process.env.FOTOS) await t.screenshot({ path: `${process.env.FOTOS}/retomar-${width}-${u.replace(/\W+/g, '').slice(0, 12)}${u.includes(velho) ? '-v' : u.includes(devolta) ? '-d' : ''}.png`, fullPage: true });
    }
  }));
  const p = await novo(); await p.goto(`${a.base}/painel`); assert.equal(await p.isVisible('text=Renata'), false); for (const f of ['Bia', 'Caio', 'Davi']) await pedir(f); await p.reload(); await p.fill('#busca', 'renata'); assert.equal(await p.isVisible('text=Renata'), true, 'a busca acha o que está recolhido');
  await p.goto(`${a.base}/painel/p/${id}`); await Promise.all([p.waitForEvent('popup'), p.click('text=Avisar no WhatsApp')]); await p.waitForSelector('text=Conversa aberta agora'); assert.ok(a.db.pedido(id).avisado_em); assert.deepEqual(erros, []); await navegador.close(); a.close();
});

test('ajustar um pedido confirmado: o total acompanha, e as telas passam na conferência', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n1 mochila' }); await ana.post('/listas/na-hora', { na_hora: '1' }); const [l] = a.db.listas(ana.id); await ana.post('/precos', Object.fromEntries(l.itens.flatMap((i, x) => [[`eco:${i.codigo}`, '10'], [`comp:${i.codigo}`, x ? '20' : '']])));
  const pedir = async (familia) => { const id = (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia, whatsapp: '11 95555-0101' }); await a.visita.post(`/p/${id}/confirmar`, { versao: String(a.db.pedido(id).enviado_em) }); return id; };
  const id = await pedir('Carla'); const cancelado = await pedir('Marcos'); await ana.post(`/painel/p/${cancelado}/separar`, { acao: 'salvar', sep0: '1' }); await a.visita.post(`/p/${cancelado}/cancelar`);
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const erros = []; const [name, value] = ana.cookie.split('=');
  const novo = async (o) => { const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, ...o }); await c.addCookies([{ name, value, url: a.base }]); const p = await c.newPage(); p.on('pageerror', (e) => erros.push(e.message)); return p; };
  const p = await novo(); const total = () => p.innerText('[data-total] strong'); await p.goto(`${a.base}/painel/p/${id}`); await p.click('text=Ajustar o pedido'); assert.match(await total(), /40,00/);
  await p.check('[name=tirar2]'); assert.match(await total(), /30,00/); await p.fill('[name=qtd0]', '3'); assert.match(await total(), /40,00/); await p.locator('[name=opcao1][value=comp]').check(); assert.match(await total(), /50,00/); assert.equal(await p.locator('.riscado').count(), 1);
  await p.click('main button:has-text("Salvar")'); await p.waitForSelector('text=O pedido mudou'); assert.match(await p.innerText('.soma'), /50,00/);
  await Promise.all([[320, 'dark'], [390, 'light'], [1280, 'light']].map(async ([width, colorScheme]) => {
    const t = await novo({ viewport: { width, height: 844 }, colorScheme, bypassCSP: true });
    for (const [u, n] of [[`/painel/p/${id}/ajustar`, 'ajustar'], [`/painel/p/${id}`, 'separar'], [`/painel/p/${cancelado}`, 'cancelado'], [`/p/${id}`, 'familia'], [`/p/${cancelado}`, 'familia-cancelado']]) {
      await t.goto(a.base + u); await t.addScriptTag({ content: axe.source });
      assert.deepEqual((await t.evaluate(() => axe.run())).violations.map((v) => `${n} ${width}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`), []); // eslint-disable-line no-undef
      assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n} passa da largura em ${width}`);
      if (process.env.FOTOS) await t.screenshot({ path: `${process.env.FOTOS}/ajuste-${width}-${n}.png`, fullPage: true });
    }
  }));
  assert.deepEqual(erros, []); await navegador.close(); a.close();
});

test('o logo começa na mesma linha do título, e o rodapé fica em uma altura só', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n1 tesoura' });
  const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const [name, value] = ana.cookie.split('=');
  await Promise.all([360, 390, 900, 1280, 1920].map(async (width) => {
    const medir = async (urls, logado) => {
      const c = await navegador.newContext({ viewport: { width, height: 800 } }); if (logado) await c.addCookies([{ name, value, url: a.base }]); const p = await c.newPage();
      for (const u of urls) {
        await p.goto(a.base + u);
        const m = await p.evaluate(() => { const caixa = (s) => document.querySelector(s)?.getBoundingClientRect(); const texto = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect(); }; const [l, h, n, f, t] = [caixa('.barra .borracha, .barra .casa strong'), texto('main h1'), caixa('.barra nav'), caixa('.rodape .borracha'), caixa('.rodape p:last-child a')]; return { logo: l.left, titulo: h.left, menuAbaixo: n && n.top > l.bottom - 4, rodape: f && t.top < f.bottom ? Math.abs((f.top + f.bottom - t.top - t.bottom) / 2) : 0, sobra: document.documentElement.scrollWidth - innerWidth }; });
        assert.ok(Math.abs(m.logo - m.titulo) <= 1, `${u} em ${width}: logo em ${m.logo}, título em ${m.titulo}`); assert.ok(m.rodape <= 1, `${u} em ${width}: rodapé desalinhado em ${m.rodape}`); assert.equal(m.sobra, 0, `${u} em ${width} passa da largura`); if (!logado) assert.ok(!m.menuAbaixo, `${u} em ${width}: o menu caiu para baixo do logo`);
      }
      await c.close();
    };
    await medir(['/', '/entrar', '/privacidade', `/l/${ana.slug}`]); await medir(['/painel', '/listas', '/precos', '/divulgar', '/plano', '/loja', '/balcao'], true);
  }));
  await navegador.close(); a.close();
});

test('o aviso de preço não tira o botão de baixo do dedo', async () => {
  const a = await subir({ leitor: null, payments: null }); const ana = await a.loja(); a.db.liberarPlano(ana.id, Date.now() + 9e8); const navegador = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const [name, value] = ana.cookie.split('=');
  await Promise.all([[390, ['750', '7,50'], 750], [1280, ['750', '7,50'], 750], [390, ['750'], 75000], [1280, ['750'], 75000]].map(async ([width, valores, centavos]) => {
    const id = await a.pedir(ana.slug, '1 coisa estranha'); const c = await navegador.newContext({ viewport: { width, height: 844 } }); await c.addCookies([{ name, value, url: a.base }]); const p = await c.newPage(); await p.goto(`${a.base}/painel/p/${id}`); const aviso = p.locator('.confira-preco');
    for (const v of valores) { await p.fill('[name=eco0]', v); if (v === '750') { await aviso.filter({ hasText: 'ponha a vírgula' }).waitFor(); await p.locator('[name=comp0]').focus(); await p.locator('[name=eco0]').focus(); } }
    const q = await p.locator('button[value=enviar]').boundingBox(); await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.down(); await p.waitForTimeout(120); await p.mouse.up();
    for (let k = 0; k < 40 && a.db.pedido(id).etapa !== 'enviado'; k += 1) await p.waitForTimeout(50); assert.deepEqual([a.db.pedido(id).etapa, a.db.pedido(id).itens[0].eco], ['enviado', centavos]); await c.close();
  }));
  await navegador.close(); a.close();
});
