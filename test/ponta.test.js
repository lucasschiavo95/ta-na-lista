// Ponta a ponta no navegador: a administração monta, a papelaria recebe, as famílias pedem, o plano é pago e a conta é apagada.
// No fim, um robô abre todos os links de cada papel em três larguras. Rota nova sem uso aqui derruba a prova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { lerTexto } from '../src/logica.js';
import { subir, ADMIN, PNG } from './_apoio.mjs';

test('ponta a ponta: todos os papéis, todas as rotas, todos os links', async () => {
  const rotas = [...readFileSync(new URL('../src/app.js', import.meta.url), 'utf8').matchAll(/^\s+\['(GET|POST)', \/(.+?)\/, /gm)].map(([, m, r]) => ({ m, re: new RegExp(r), r, usos: 0 }));
  let falhar = false; const leitor = async () => { if (falhar) { falhar = false; throw new Error('fora do ar'); } return { itens: lerTexto('2 cadernos\n1 tesoura\n4 rolos de papel higiênico'), uso: { entrada: 5000, saida: 900 } }; };
  const a = await subir({ leitor }); const b = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); const problemas = []; 
  const mal = (x) => { problemas.push(x); };
  const CEL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }; const PC = { viewport: { width: 1280, height: 800 } };
  const abrir = async (quem, o) => {
    const c = await b.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, bypassCSP: false, ...o }); const p = await c.newPage(); p.setDefaultTimeout(5000);
    c.on('request', (q) => { const u = new URL(q.url()); if (u.origin === a.base && q.resourceType() === 'image') { const x = rotas.find((z) => z.m === 'GET' && z.re.test(u.pathname)); if (x) x.usos++; } }); p.on('pageerror', (e) => mal(`${quem}: erro de script: ${e.message} em ${p.url()}`)); p.on('dialog', (d) => d.accept());
    p.on('console', (m) => m.type() === 'error' && !/status of 4/.test(m.text()) && mal(`${quem}: console: ${m.text().slice(0, 160)}`));
    c.on('response', (r) => { const u = new URL(r.url()); if (u.origin !== a.base) return; const x = rotas.find((q) => q.m === r.request().method() && q.re.test(u.pathname)); if (x) x.usos++; if (r.status() >= 500) mal(`${quem}: ${r.status()} ${u.pathname}`); });
    p.vai = async (u) => { const r = await p.goto(a.base + u); return r; }; p.toca = async (texto, tipo = 'button,a.botao') => { const alvo = p.locator(`main :is(${tipo})`, { hasText: texto }).locator('visible=true').first(); await alvo.click(); await p.waitForTimeout(150); await p.waitForLoadState(); };
    p.h1 = async () => (await p.locator('h1').first().textContent()).trim(); return p;
  };
  const passo = async (nome, fn) => { try { await fn(); } catch (e) { mal(`${nome}: ${e.message.split('\n').slice(0, 6).join(' ').slice(0, 420)}`); } };
  const usar = (m, re) => { rotas.find((x) => x.m === m && re.test(x.r)).usos++; };
  const eu = await abrir('admin', { ...PC, httpCredentials: { username: 'admin', password: 'senha-bem-comprida' } }); const dona = await abrir('dona', PC); const m1 = await abrir('mãe 1', CEL); const m2 = await abrir('pai 2', CEL); const m3 = await abrir('avó 3', CEL);
  let id; let slug; let entrega; let pedido1; let pedido2; let pedido3;
  const pdf = async (html) => { const q = await b.newPage(); await q.setContent(html); const r = await q.pdf(); await q.close(); return r; };

  /* ---- Administração ---- */
  await passo('admin: guarda listas de PDF antes da visita', async () => {
    await eu.vai('/admin/listas'); const buffer = await pdf(['1º ANO', '2º ANO'].map((t) => `<div style="break-after:page"><h1>Escola Horizonte</h1><h2>LISTA DE MATERIAL – ${t}</h2><p>04 cadernos brochura</p><p>01 estojo</p><p>01 tesoura sem ponta</p><p>01 livro Aprender Mais volume 1</p></div>`).join(''));
    await eu.setInputFiles('[data-varias] input[type=file]', { name: 'h.pdf', mimeType: 'application/pdf', buffer }); await eu.getByText('2 turmas encontradas').waitFor(); await eu.toca('Guardar listas'); assert.equal(a.db.acervo().length, 2);
});
  await passo('admin: cria a loja, traz as listas e confere', async () => {
    await eu.vai('/admin'); await eu.fill('#nome', 'Papelaria Ipê'); await eu.fill('#whatsapp', '11955550100'); await eu.toca('Criar e montar'); id = eu.url().split('/').pop(); await eu.check('input[name=escola]'); await eu.toca('Trazer para a loja'); await eu.getByText('2 listas entraram').waitFor(); slug = a.db.loja(id).slug;
});
  await passo('admin: preços, "não vendo", resposta na hora e cor', async () => {
    await eu.toca('Preencher preços'); await eu.fill('[name="eco:caderno-brochura"], input[name^="eco:"] >> nth=0', '12,90').catch(() => {}); const itens = a.db.listas(id)[0].itens;
    for (const i of itens) { if (/livro/i.test(i.nome)) await eu.check(`[name="falta:${i.codigo}"]`); else { await eu.fill(`[name="eco:${i.codigo}"]`, '10,00'); await eu.fill(`[name="comp:${i.codigo}"]`, '25,50'); } }
    await eu.toca('Salvar preços'); await eu.getByText('Todas as listas estão prontas').waitFor(); await eu.check('[name=na_hora]'); await eu.locator('#na-hora button').click(); await eu.waitForLoadState(); assert.equal(a.db.loja(id).na_hora, 1);
    await eu.vai(`/admin/${id}`); await eu.toca('Abrir a loja'); await eu.locator('[name=cor][value=verde]').check({ force: true }); await eu.setInputFiles('[name=logo]', { name: 'l.png', mimeType: 'image/png', buffer: PNG }); await eu.toca('Salvar a cara'); await eu.getByText('Dados salvos').waitFor(); assert.equal(a.db.loja(id).cor, 'verde');
});
  await passo('admin: link de entrega', async () => { await eu.vai(`/admin/${id}`); await eu.toca('Criar link de entrega'); entrega = (await eu.locator('main textarea').first().inputValue()).match(/\/redefinir\/[\w-]+/)[0]; });

  /* ---- A papelaria recebe a loja ---- */
  await passo('dona: cria a senha pelo link, e o link morre', async () => {
    await dona.vai(entrega); await dona.fill('#email', 'ipe@loja.com'); await dona.fill('#senha', 'ipe amarelo 2027'); await dona.locator('main form button').last().click(); await dona.waitForURL('**/painel*'); assert.equal((await dona.request.get(a.base + entrega)).status(), 404);
    await eu.vai(`/admin/${id}`); assert.match(await eu.locator('main').innerText(), /Esqueceu a senha/); assert.equal((await eu.request.post(`${a.base}/admin/${id}/montar`, { maxRedirects: 0 })).status(), 403, 'admin perde o acesso');
});
  await passo('dona: sai e entra de novo', async () => { await dona.vai('/loja'); await dona.toca('Sair da conta'); await dona.vai('/painel'); assert.match(dona.url(), /entrar/); await dona.fill('#email', 'ipe@loja.com'); await dona.fill('#senha', 'ipe amarelo 2027'); await dona.locator('main form button').last().click(); await dona.waitForURL('**/painel*'); });
  await passo('dona: dados da loja, marcas, planilha e cartaz', async () => {
    await dona.vai('/loja'); await dona.fill('[name=endereco]', 'Rua das Flores, 10'); await dona.fill('[name=horario]', 'Seg a sáb, 8h às 18h'); await dona.toca('Salvar dados'); await dona.getByText('Dados salvos').waitFor();
    await dona.vai('/precos'); await dona.locator('summary', { hasText: 'Colar de uma planilha' }).click(); await dona.fill('#colado', 'Mochila;89,90;199,90\nCaneta azul;2,50\nPasta com elástico;9,90'); await dona.toca('Ler a tabela'); if (await dona.locator('button', { hasText: 'Guardar os preços' }).count()) await dona.toca('Guardar os preços'); await dona.getByText('Preços salvos').waitFor(); assert.equal(a.db.precos(id).mochila.comp, 19990);
    await dona.vai('/precos/marcas'); await dona.fill('[name="marca_eco:mochila"]', 'Marca Exemplo'); await dona.toca('Salvar'); assert.equal(a.db.precos(id).mochila.marcas.eco, 'Marca Exemplo');
    await dona.vai('/divulgar'); await dona.vai('/divulgar/cartaz'); assert.match(await dona.locator('body').innerText(), /Ipê/); await dona.vai('/divulgar/qr.svg');
});
  await passo('dona: cadastra, copia, corrige e apaga lista', async () => {
    await dona.vai('/listas'); await dona.locator('summary', { hasText: 'Cadastrar uma lista' }).click(); await dona.fill('#escola', 'Colégio Mar'); await dona.fill('#turma', '6º ano'); await dona.fill('#itens', '1 mochila\n3 canetas azuis'); await dona.toca('Cadastrar lista'); await dona.waitForURL(/listas\/[\w-]{10,}/);
    await dona.fill('#extra', '1 agenda'); await dona.toca('Salvar lista'); await dona.getByText('Lista salva').waitFor(); await dona.locator('summary', { hasText: 'Usar em outra turma' }).click(); await dona.locator('form[action$="/copiar"] [name=turma]').fill('7º ano'); await dona.toca('Copiar lista'); await dona.getByText('Lista copiada').waitFor(); assert.equal(a.db.listas(id).length, 4); await dona.toca('Apagar lista'); assert.equal(a.db.listas(id).length, 3);
});
  /* ---- Família 1: na hora, do link da turma até a entrega ---- */
  await passo('mãe 1: pelo link da turma, risca, muda e confirma', async () => {
    const link = await (async () => { await dona.vai(`/listas/${a.db.listas(id).find((l) => l.turma === '1º ano').id}`); return (await dona.locator('main textarea').evaluateAll((ts) => ts.map((t) => t.value).join(' '))).match(/\/l\/[\w-]+\/t\/[\w-]+/)[0]; })();
    await m1.vai(link); if (/\/l\//.test(m1.url())) await m1.toca(/Continuar|Começar|Abrir|Fazer|Ver/); await m1.locator('.item label').nth(1).click(); await m1.locator('[aria-label^="Aumentar"]').first().click(); await m1.fill('#familia', 'Carla'); await m1.fill('#whatsapp', '11955550101'); await m1.toca('Pedir orçamento de 2 itens'); assert.match(await m1.h1(), /ficou pronto/); assert.match(await m1.locator('main').innerText(), /A papelaria não tem.*Aprender/s);
    await m1.click('[data-todos=comp]'); await m1.toca('Confirmar pedido'); assert.equal(await m1.h1(), 'Pedido confirmado'); pedido1 = m1.url().split('/').pop(); const p = a.db.pedido(pedido1); assert.deepEqual(p.itens.filter((i) => !i.tenho && !i.falta).map((i) => [i.qtd, i.opcao]), [[5, 'comp'], [1, 'comp']]);
});
  await passo('dona: aviso chega sozinho, separa, ajusta, avisa e a mãe vê mudar', async () => {
    await dona.vai('/painel'); assert.match(await dona.h1(), /1 pedido para separar/); await dona.vai('/painel/itens'); assert.match(await dona.locator('main').innerText(), /5/); await dona.vai(`/painel/p/${pedido1}`); await dona.locator('.item input').first().check(); await dona.getByText('Salvo.').waitFor(); await dona.toca('Ajustar o pedido'); await dona.fill('#extra', '2 canetas azuis'); await dona.toca('Salvar'); await dona.getByText('O pedido mudou').waitFor(); await m1.waitForTimeout(1700); const voltar = () => m1.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await voltar(); await m1.getByText('Caneta').first().waitFor({ timeout: 4000 });
    await dona.toca('Está tudo separado'); await dona.getByText('Falta marcar 2 itens').waitFor(); for (const x of await dona.locator('.item input').all()) await x.check(); await dona.getByText('Salvo.').waitFor(); await dona.toca('Está tudo separado'); assert.equal(await dona.h1(), 'Pronto para retirar'); { const [aba] = await Promise.all([dona.context().waitForEvent('page'), dona.toca('Avisar')]); await aba.close(); } await dona.waitForTimeout(400); assert.ok(a.db.pedido(pedido1).avisado_em, 'marcou que avisou'); await m1.waitForTimeout(1700); await voltar(); await m1.getByText('Pode vir buscar').waitFor({ timeout: 4000 }); await dona.reload(); await dona.toca('Voltar para a separação'); await dona.toca('Está tudo separado'); await dona.toca('Marcar como entregue'); assert.equal(a.db.pedido(pedido1).etapa, 'entregue'); await m1.reload(); assert.match(await m1.h1(), /entregue|retirad|Obrigad|Material/i);
});
  /* ---- Família 2: lista digitada, a loja põe o preço, vence, renova, cancela ---- */
  await passo('pai 2: digita a lista e a loja orça', async () => {
    await m2.vai(`/l/${slug}`); await m2.fill('#texto', '2 cadernos universitários\n1 compasso\n1 flauta doce'); await m2.locator('form:has(#texto) button:not([type=button])').last().click(); await m2.waitForURL('**/p/*'); pedido2 = m2.url().split('/').pop(); await m2.fill('#familia', 'Rogério'); await m2.fill('#whatsapp', '11955550102'); await m2.toca('Pedir orçamento'); assert.match(await m2.h1(), /Recebemos/);
    await dona.vai(`/painel/p/${pedido2}`); const cs = await dona.locator('input[name^="eco"]').all(); for (const c of cs) if (!(await c.inputValue())) await c.fill('20'); await dona.locator('summary', { hasText: 'Guardar como lista' }).waitFor(); await dona.toca('Enviar orçamento'); await m2.getByText('ficou pronto').waitFor({ timeout: 25000 }); // muda sozinha
});
  await passo('pai 2: vence, pede de novo, confirma, cancela, e a loja desfaz', async () => {
    a.db.mudar(pedido2, ['enviado'], (p) => { p.enviado_em = Date.now() - 6 * 864e5; }); await m2.reload(); assert.match(await m2.h1(), /venceu/); await dona.vai(`/painel/p/${pedido2}`); assert.match(await dona.locator('main').innerText(), /venceu/i); await m2.toca('Pedir os preços de hoje'); await dona.vai(`/painel/p/${pedido2}`); await dona.toca('Enviar orçamento'); await m2.reload(); await m2.toca('Confirmar pedido'); await m2.toca('Cancelar o pedido'); assert.equal(await m2.h1(), 'Pedido cancelado'); await dona.reload(); assert.match(await dona.h1(), /cancelado/); await dona.toca('Desfazer o cancelamento'); assert.equal(a.db.pedido(pedido2).etapa, 'separar'); await dona.toca('Cancelar o pedido'); await dona.toca('Apagar pedido'); assert.equal(a.db.pedido(pedido2), undefined); await m2.reload(); assert.match(await m2.locator('body').innerText(), /não|Não/);
});
  /* ---- Família 3: foto, balcão, fim do teste e pagamento ---- */
  await passo('avó 3: manda foto (leitura simulada) e apaga', async () => {
    await m3.vai(`/l/${slug}`); await m3.setInputFiles('#fotos', { name: 'f.png', mimeType: 'image/png', buffer: PNG }); await m3.locator('form:has(#fotos) button:not([type=button])').last().click(); await m3.waitForURL('**/p/*'); await m3.getByText('Risque o que').waitFor({ timeout: 20000 }); assert.equal((await m3.request.get(`${m3.url()}/arquivo/0`)).status(), 200); usar('GET', /arquivo/); assert.match(await m3.locator('main').innerText(), /uso coletivo/); await m3.toca('Apagar esta lista'); assert.equal(await m3.h1(), 'Lista apagada');
    falhar = true; await m3.vai(`/l/${slug}`); await m3.setInputFiles('#fotos', { name: 'f.png', mimeType: 'image/png', buffer: PNG }); await m3.locator('form:has(#fotos) button:not([type=button])').last().click(); await m3.getByText('Não deu para ler').waitFor({ timeout: 20000 }); await m3.toca('Tentar de novo'); await m3.getByText('Risque o que').waitFor({ timeout: 20000 });
});
  await passo('balcão: turma, fecha, imprime, entrega', async () => {
    await dona.vai('/balcao'); await dona.toca('6º ano'); await dona.fill('#familia', 'Seu Jorge'); await dona.toca('Ver o orçamento'); if (await dona.locator('button[value=enviar]').count()) { for (const c of await dona.locator('input[name^="eco"]').all()) if (!(await c.inputValue())) await c.fill('30'); await dona.locator('button[value=enviar]').click(); await dona.waitForLoadState(); }
    pedido3 = dona.url().split('/').pop(); assert.match(await dona.h1(), /Orçamento de Seu Jorge/); await dona.vai(`/painel/p/${pedido3}/papel`); assert.match(await dona.locator('.papel').innerText(), /Seu Jorge/); await dona.vai(`/painel/p/${pedido3}`); await dona.toca('Corrigir o orçamento'); await dona.locator('button[value=enviar]').click(); await dona.waitForLoadState(); await dona.toca('Fechar pedido'); await dona.toca('Já entreguei'); assert.equal(a.db.pedido(pedido3).etapa, 'entregue'); assert.equal(a.db.loja(id).envios, 0, 'gastou os 3 do teste');
});
  await passo('fim do teste: quarto pedido fica guardado e leva ao plano', async () => {
    await m2.vai(`/l/${slug}`); const fechada = m2.locator('details:not([open]) > summary', { hasText: 'Horizonte' }); if (await fechada.count()) await fechada.click(); await m2.toca('2º ano'); if (!(await m2.inputValue('#familia'))) await m2.fill('#familia', 'Rogério'); await m2.fill('#whatsapp', '11955550102'); await m2.toca('Pedir orçamento'); assert.match(await m2.h1(), /Recebemos/); pedido2 = m2.url().split('/').pop(); await dona.vai(`/painel/p/${pedido2}`); assert.match(await dona.locator('main').innerText(), /usou os 3 orçamentos/); await dona.toca('Ativar o plano'); assert.match(dona.url(), /plano/);
});
  await passo('plano: gera o Pix, paga, e o pedido guardado sai', async () => {
    if (await dona.locator('main button', { hasText: /Pagar|Pix|Gerar|Ativar/ }).count()) await dona.toca(/Pagar|Pix|Gerar|Ativar/); assert.match(await dona.locator('main').innerText(), /CODIGO|Pix/); a.pix.status = 'PAID'; assert.equal((await a.webhook('pix_1', 'errado')).status, 401); assert.equal((await a.webhook('pix_1')).status, 200); rotas.find((r) => /abacatepay/.test(r.r)).usos++; await dona.reload(); assert.match(await dona.locator('main').innerText(), /ativo/i); await dona.vai(`/painel/p/${pedido2}`); if (/envie/.test(await dona.h1())) await dona.toca('Enviar orçamento'); await m2.reload(); assert.match(await m2.h1(), /ficou pronto/); await eu.vai('/admin'); assert.match(await eu.locator('main').innerText(), /490,00/);
});
  await passo('cópia dos dados abre e tem tudo', async () => { const r = await eu.request.get(`${a.base}/admin/copia`, { headers: ADMIN }); usar('GET', /admin.*copia/); const pasta = mkdtempSync(join(tmpdir(), 'copia-')); const arquivo = join(pasta, 'copia.db'); writeFileSync(arquivo, await r.body()); const d = new DatabaseSync(arquivo, { readOnly: true }); assert.equal(d.prepare('select count(*) n from lojas').get().n, 1); assert.ok(d.prepare('select count(*) n from pedidos').get().n >= 3); d.close(); rmSync(pasta, { recursive: true }); });
  await passo('outra loja: cadastro próprio, várias listas, tabela, balcão digitado e descartado', async () => {
    const d = await abrir('dona 2', CEL); await d.vai('/criar-conta'); await d.fill('#nome', 'Papelaria Beira Rio'); await d.fill('#whatsapp', '11955550111'); await d.fill('#email', 'beira@loja.com'); await d.fill('#senha', 'beira rio 2027'); await d.toca('Criar conta'); await d.waitForURL('**/painel*'); const outra = a.db.lojaPorEmail('beira@loja.com').id;
    await d.vai('/listas'); await d.locator('summary', { hasText: 'Cadastrar várias' }).click(); await d.fill('#varias', '# Escola Rio | 1º ano\n1 estojo\n# Escola Rio | 2º ano\n1 estojo\n1 tesoura'); await d.toca('Cadastrar listas'); assert.equal(a.db.listas(outra).length, 2);
    await d.vai('/precos'); await d.fill('[name="eco:estojo"]', '14,90'); await d.fill('[name="eco:tesoura"]', '7,50'); await d.toca('Salvar preços'); await d.getByText('Todos os itens das suas listas têm preço').waitFor();
    await d.vai('/balcao'); await d.fill('#texto', '1 estojo\n2 tesouras'); await d.locator('form:has(#texto) button:not([type=button])').last().click(); await d.waitForURL(/balcao\/./); await d.toca('Descartar'); await d.vai('/balcao'); await d.fill('#texto', '1 estojo\n2 tesouras'); await d.locator('form:has(#texto) button:not([type=button])').last().click(); await d.waitForURL(/balcao\/./); await d.toca('Ver o orçamento'); assert.match(await d.locator('main').innerText(), /29,90/);
    // vencido no balcão, guardar como lista, uma loja não vê a outra
    const x = d.url().split('/').pop(); a.db.mudar(x, ['enviado'], (p) => { p.enviado_em = Date.now() - 6 * 864e5; }); await d.reload(); assert.match(await d.locator('main').innerText(), /venceu/i); await d.locator('form[action$="/renovar"] button').first().click(); await d.waitForLoadState(); for (const u of [`/painel/p/${pedido1}`, `/listas/${a.db.listas(id)[0].id}`]) assert.equal((await d.request.get(a.base + u)).status(), 404, u);
    await d.vai(`/painel/p/${x}`); if (await d.locator('button[value=enviar]').count()) await d.locator('button[value=enviar]').click(); await d.waitForLoadState(); await d.locator('summary', { hasText: 'Guardar como lista' }).click(); await d.fill('#escola', 'Escola Rio'); await d.fill('#turma', '3º ano'); await d.toca('Guardar lista'); usar('POST', /guardar/); const g = a.db.listas(outra).find((l) => l.turma === '3º ano'); assert.deepEqual(g.itens.map((i) => i.qtd), [1, 2]); assert.doesNotMatch(JSON.stringify(g), /familia|whatsapp/);
    assert.equal((await d.request.get(`${a.base}/listas/novidades`)).ok(), true); assert.equal((await d.request.get(`${a.base}/plano/status`)).ok(), true); usar('GET', /listas.*novidades/); usar('GET', /plano.*status/);
});
  await passo('conta própria: pede o cadastro, a administração cadastra e encerra, a loja troca a senha', async () => {
    const d = await abrir('dona 3', CEL); await d.vai('/criar-conta'); await d.fill('#nome', 'Papelaria da Serra'); await d.fill('#whatsapp', '11955550133'); await d.fill('#email', 'serra@loja.com'); await d.fill('#senha', 'serra azul 2027'); await d.toca('Criar conta'); await d.waitForURL('**/painel*'); const x = a.db.lojaPorEmail('serra@loja.com').id;
    await d.toca('Pedir o cadastro'); await d.waitForURL('**/listas#ajuda'); assert.match(await d.locator('#ajuda').innerText(), /até 2 dias/);
    await eu.vai('/admin'); await eu.locator('a', { hasText: 'Papelaria da Serra' }).click(); await eu.toca('Cadastrar listas'); await eu.waitForURL('**/listas'); await eu.locator('summary', { hasText: 'Cadastrar várias' }).click(); await eu.fill('#varias', '# Escola Serra | 1º ano\n1 estojo'); await eu.toca('Cadastrar listas'); assert.equal(a.db.listas(x).length, 1);
    await eu.locator('a', { hasText: 'Voltar à montagem' }).click(); await eu.toca('Encerrar o acesso'); await eu.waitForLoadState(); assert.equal(a.db.loja(x).ajuda, 0);
    await d.vai('/loja'); await d.locator('summary', { hasText: 'Trocar a senha' }).click(); await d.fill('#atual', 'serra azul 2027'); await d.fill('#nova', 'serra verde 2028'); await d.locator('form[action="/loja/senha"] button:not([type=button])').click(); await d.waitForURL('**/loja?salvo'); await d.vai('/painel');
    await d.vai('/precos'); await d.fill('[name="eco:estojo"]', '1490'); await d.locator('[name="comp:estojo"]').focus(); assert.match(await d.locator('.confira-preco').innerText(), /1\.490,00.*14,90/); await d.fill('[name="eco:estojo"]', '14,90'); await d.locator('[name="comp:estojo"]').focus(); assert.equal(await d.locator('.confira-preco').textContent(), ''); await d.vai('/loja');
  });
  await passo('admin: libera e tira o plano, apaga loja em montagem, tira escola guardada', async () => {
    await eu.vai('/admin'); await eu.locator('summary', { hasText: 'Montar uma papelaria' }).click(); await eu.fill('#nome', 'Loja de passagem'); await eu.fill('#whatsapp', '11955550122'); await eu.toca('Criar e montar'); const x = eu.url().split('/').pop(); await eu.toca('Liberar o plano'); assert.ok(a.db.loja(x).pago_ate); await eu.toca('Voltar para o teste'); assert.equal(a.db.loja(x).pago_ate, null); await eu.toca('Apagar esta loja'); assert.equal(a.db.loja(x), undefined);
    await eu.vai('/admin/listas'); const antes = a.db.acervo().length; await eu.locator('.divisoria summary').first().click(); await eu.toca('Tirar esta escola'); assert.ok(a.db.acervo().length < antes);
});
  await passo('endereços soltos', async () => { for (const [u, s] of [['/exemplo', [301, 302, 303, 308]], ['/saude', [200]], ['/robots.txt', [200]], ['/pago', [200]], ['/pagar/cs_nada', [404]], ['/nao-existe', [404]], ['/admin/nao-existe', [404]]]) { const x = await eu.request.get(a.base + u, { maxRedirects: 0, headers: ADMIN }); assert.ok(s.includes(x.status()), `${u} ${x.status()}`); const y = rotas.find((z) => z.m === 'GET' && z.re.test(u)); if (y) y.usos++; } assert.equal((await eu.request.post(`${a.base}/webhooks/stripe`, { data: '{}' })).status(), 401); usar('POST', /stripe/); });
  /* ---- Abre todos os links, por papel, em três larguras ---- */
  const rodar = async (quem, p, inicios) => {
    const vistos = new Set(); const fila = [...inicios]; let n = 0; const tamanhos = [[320, 700], [390, 844], [1280, 800]];
    while (fila.length && n < 60) {
      const u = fila.shift(); if (vistos.has(u)) continue; vistos.add(u); n++; let r; try { r = await p.goto(a.base + u, { timeout: 8000 }); } catch (e) { if (!/Download/.test(e.message)) mal(`${quem} ${u}: ${e.message.split('\n')[0]}`); continue; }
      if (!r || r.status() >= 400) { mal(`${quem} ${u}: ${r?.status()}`); continue; } if (!/html/.test(r.headers()['content-type'] ?? '')) continue;
      for (const [w, h] of tamanhos) { await p.setViewportSize({ width: w, height: h }); const v = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, ruim: document.body.innerText.match(/\b(undefined|NaN|null)\b|\[object|\$\{/)?.[0], h1: document.querySelectorAll('h1').length, ids: [...document.querySelectorAll('[id]')].map((e) => e.id).filter((x, i, l) => l.indexOf(x) !== i) })); if (v.sw > w) mal(`${quem} ${u}: passa da tela em ${w} (${v.sw})`); if (v.ruim) mal(`${quem} ${u}: texto "${v.ruim}"`); if (w === 390 && v.h1 !== 1 && !/papel|cartaz/.test(u)) mal(`${quem} ${u}: ${v.h1} títulos h1`); if (w === 390 && v.ids.length) mal(`${quem} ${u}: ids repetidos ${v.ids.slice(0, 4)}`); }
      await p.evaluate(axe.source).catch(() => {}); const viol = await p.evaluate(() => globalThis.axe?.run({ resultTypes: ['violations'] }).then((x) => x.violations.map((k) => `${k.id} ${k.nodes[0].html.slice(0, 80)}`))) ?? ['sem axe']; if (viol.length) mal(`${quem} ${u}: axe ${viol.join(' | ')}`);
      for (const l of await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((x) => x.href))) { const x = new URL(l); if (x.origin === a.base && !/\/(copia)$/.test(x.pathname)) { const c = x.pathname + x.search; if (!vistos.has(c)) fila.push(c); if (x.hash && x.pathname === new URL(p.url()).pathname && !await p.locator(`[id="${x.hash.slice(1)}"]`).count()) mal(`${quem} ${u}: âncora morta ${x.hash}`); } }
    }
    assert.ok(n > 5, `${quem}: ${n} páginas`);
  };
  const copiaDe = async (p, o) => { const c = await b.newContext({ ...o, bypassCSP: true, storageState: await p.context().storageState() }); return c.newPage(); };
  await Promise.all([['visitante', m3, ['/', '/entrar', '/criar-conta', '/privacidade', '/termos', '/exemplo/', `/l/${slug}`], {}], ['família', m2, [`/p/${pedido2}`, `/p/${pedido1}`], {}], ['loja', dona, ['/painel', '/balcao', '/precos/marcas', '/listas/precos', `/painel/p/${pedido2}/fechar`, `/painel/p/${pedido3}`], {}], ['admin', eu, ['/admin', `/admin/${id}`], { httpCredentials: { username: 'admin', password: 'senha-bem-comprida' } }]].map(async ([q, p, i, o]) => { const x = await copiaDe(p, o); for (const e of ['response']) x.context().on(e, (r) => { const u = new URL(r.url()); const y = rotas.find((z) => z.m === r.request().method() && z.re.test(u.pathname)); if (y) y.usos++; }); await rodar(q, x, i); }));
  await passo('dona: apaga a conta, e nada sobra no ar', async () => { await dona.vai('/loja'); const s = dona.locator('summary', { hasText: 'Apagar conta' }); if (await s.count()) await s.click(); const f = dona.locator('form[action="/loja/apagar"]'); await f.locator('[name=senha]').fill('errada demais'); await f.locator('button').last().click(); await dona.waitForLoadState(); assert.match(await dona.locator('main').innerText(), /Senha incorreta/); if (await s.count()) await s.click().catch(() => {}); if (!(await f.locator('[name=senha]').isVisible())) await s.click(); await f.locator('[name=senha]').fill('ipe amarelo 2027'); await f.locator('button').last().click(); await dona.waitForLoadState(); assert.equal(await dona.h1(), 'Conta apagada'); for (const u of [`/l/${slug}`, `/p/${pedido2}`]) assert.equal((await m2.request.get(a.base + u)).status(), 404, u); });
  await b.close(); a.close();
  assert.deepEqual(problemas, []);
  assert.deepEqual(rotas.filter((r) => !r.usos).map((r) => `${r.m} ${r.r}`), [], 'rota sem uso no percurso');
});

test('cada rota fechada, aberta por quem não pode: sem conta, com outra conta e sem ser a administração', async () => {
  const a = await subir({}); const ana = await a.loja(); const bia = await a.loja('bia@loja.com', 'Papelaria da Bia'); await ana.post('/listas', { varias: '# Escola | 1º ano\n1 estojo' }); const lista = a.db.listas(ana.id)[0].id; const pedido = await a.pedir(ana.slug, '1 estojo\n1 cola'); const antes = JSON.stringify([a.db.pedido(pedido), a.db.listas(ana.id), a.db.loja(ana.id)]);
  const rotas = [...readFileSync(new URL('../src/app.js', import.meta.url), 'utf8').matchAll(/^\s+\['(GET|POST)', \/\^(.+?)\$\/, /gm)].map(([, m, r]) => ({ m, u: r.replace(/\\\//g, '/').replace(/\\\./g, '.').replace('([\\w-]+)', r.startsWith('\\/listas') ? lista : r.startsWith('\\/admin') ? ana.id : pedido) }));
  const chamar = (quem, { m, u }) => (m === 'GET' ? quem.get(u) : quem.post(u, { escola: 'X', turma: 'Y', eco0: '1', acao: 'enviar', senha: 'uma senha boa' })); let vistas = 0;
  for (const r of rotas.filter((x) => /^\/(painel|balcao|listas|precos|divulgar|loja|plano)(\/|$)/.test(x.u))) { const x = await chamar(a.visita, r); assert.equal(x.status, 303, `${r.m} ${r.u} sem conta`); assert.equal(x.headers.get('location'), '/entrar', `${r.m} ${r.u}`); vistas++; if (r.u.includes(pedido) || r.u.includes(lista)) assert.equal((await chamar(bia, r)).status, /listas.*apagar/.test(r.u) ? 303 : 404, `${r.m} ${r.u} com outra conta`); // apagar lista só procura na própria conta, e um toque repetido não vira erro
     }
  for (const r of rotas.filter((x) => x.u.startsWith('/admin'))) { for (const quem of [a.visita, ana]) assert.equal((await chamar(quem, r)).status, 401, `${r.m} ${r.u} sem ser a administração`); vistas++; }
  assert.ok(vistas > 60, `só ${vistas} rotas`); assert.equal(JSON.stringify([a.db.pedido(pedido), a.db.listas(ana.id), a.db.loja(ana.id)]), antes, 'nada mudou'); a.close();
});
