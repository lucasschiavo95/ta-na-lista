import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLimitador, lerWhatsapp } from '../src/app.js';
import { DAY, VALIDADE_DIAS, openDb } from '../src/db.js';
import { LeituraErro } from '../src/leitor.js';
import { loadConfig } from '../src/config.js';
import { ADMIN, PNG, subir } from './_apoio.mjs';

const PDF = Buffer.from('%PDF-1.4 lista');

test('da foto à retirada', async () => {
  const a = await subir(); const ana = await a.loja();
  assert.match(ana.setCookie, /HttpOnly; SameSite=Lax/);
  assert.equal(ana.slug, 'papelaria-da-ana');
  const { id } = await a.mandar(ana.slug, [PNG, PDF]);
  assert.equal(a.db.pedido(id).etapa, 'revisando');
  assert.equal((await ana.texto('/painel')).includes(id), false, 'rascunho não aparece para a loja');
  const conferir = await a.visita.texto(`/p/${id}`);
  assert.match(conferir, /3 itens encontrados/); assert.match(conferir, /uso coletivo/);
  await a.visita.post(`/p/${id}/pedir`, { acao: 'incluir', extra: '1 tablado de xadrez', qtd0: '3', tenho2: '1' });
  assert.deepEqual(a.db.pedido(id).itens.map((i) => [i.qtd, i.tenho]), [[3, false], [1, false], [4, true], [1, false]]);
  assert.equal((await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '123', qtd0: '3', tenho2: '1' })).status, 400);
  assert.equal((await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '+55 (11) 95555-0101', qtd0: '3', tenho2: '1' })).status, 303);
  assert.match(await a.visita.texto(`/p/${id}`), /wa\.me\/5511955550100/);

  assert.match(await ana.texto('/painel'), /3 itens, 3 sem preço/);
  assert.equal((await ana.get(`/p/${id}/arquivo/0`)).headers.get('content-type'), 'image/png');
  assert.match((await ana.get(`/p/${id}/arquivo/1`)).headers.get('content-disposition'), /attachment/);
  const falta = await ana.post(`/painel/p/${id}/enviar`, { eco0: '13,90', comp0: '27,90', eco1: '4,90', comp1: '', eco3: '', comp3: '' });
  assert.equal(falta.status, 400); assert.match(await falta.text(), /Falta o preço de 1 item/);
  assert.equal(a.db.pedido(id).itens[0].eco, 1390, 'o que já foi digitado não se perde');
  assert.equal((await ana.post(`/painel/p/${id}/enviar`, { eco0: '13,90', comp0: '27,90', eco1: '4,90', comp1: '', eco3: '25', comp3: '40' })).status, 303);
  assert.match(await ana.texto(`/painel/p/${id}`), /wa\.me\/5511955550101\?text=Oi%2C%20Carla/);

  const p = a.db.pedido(id);
  const quadro = await a.visita.texto(`/p/${id}`);
  assert.match(quadro, /R\$\s71,60/); assert.match(quadro, /R\$\s128,60/);
  assert.equal((await a.visita.post(`/p/${id}/confirmar`, { versao: '1' })).status, 409);
  assert.equal(a.db.pedido(id).etapa, 'enviado');
  await a.visita.post(`/p/${id}/confirmar`, { versao: p.enviado_em, opcao0: 'comp', opcao3: 'eco' });
  assert.match(await a.visita.texto(`/p/${id}`), /R\$\s113,60/);
  await a.visita.post(`/p/${id}/apagar`);
  assert.equal(a.db.pedido(id).etapa, 'separar', 'pedido confirmado não é apagado pela família');

  const parcial = await ana.post(`/painel/p/${id}/separar`, { acao: 'pronto', sep0: '1' });
  assert.equal(parcial.status, 400); assert.match(await parcial.text(), /Falta marcar 2 itens/);
  await ana.post(`/painel/p/${id}/separar`, { acao: 'pronto', sep0: '1', sep1: '1', sep3: '1' });
  assert.match(await a.visita.texto(`/p/${id}`), /Pode vir buscar/);
  await ana.post(`/painel/p/${id}/entregar`);
  assert.equal(a.db.pedido(id).etapa, 'entregue');

  // A lista seguinte já vem com os preços.
  const outro = await a.pedir(ana.slug, '1 caderno\n2 tablados de xadrez');
  assert.match(await ana.texto('/painel'), /todos com preço/);
  assert.deepEqual(a.db.pedido(outro).itens.map((i) => [i.eco, i.comp]), [[1390, 2790], [2500, 4000]]);
  a.close();
});

test('uma papelaria não vê nem mexe no que é de outra', async () => {
  const a = await subir(); const ana = await a.loja(); const beto = await a.loja('beto@x.com', 'Papelaria da Ana');
  assert.equal(beto.slug, 'papelaria-da-ana-2');
  const id = await a.pedir(ana.slug, '1 caderno');
  assert.equal((await beto.get(`/painel/p/${id}`)).status, 404);
  for (const acao of ['enviar', 'reabrir', 'separar', 'entregar', 'apagar']) {
    assert.equal((await beto.post(`/painel/p/${id}/${acao}`, { eco0: '1' })).status, 404, acao);
    assert.equal((await a.visita.post(`/painel/p/${id}/${acao}`)).headers.get('location'), '/entrar');
  }
  for (const p of ['/painel', '/painel/novidades', '/precos', '/divulgar', '/divulgar/cartaz', '/divulgar/qr.svg', '/loja', '/plano']) assert.equal((await a.visita.get(p)).headers.get('location'), '/entrar', p);
  assert.equal(a.db.pedido(id).itens[0].eco, null);
  await ana.post('/precos', { 'eco:tesoura': '5', 'comp:tesoura': '' });
  assert.equal(a.db.precos(beto.id).tesoura.eco, null);
  a.close();
});

test('teste grátis: três envios, corrigir não gasta outro, e o preço digitado fica salvo', async () => {
  const a = await subir(); const ana = await a.loja();
  const ids = [];
  for (let i = 0; i < 4; i++) ids.push(await a.pedir(ana.slug, '1 caderno'));
  for (const id of ids.slice(0, 3)) assert.equal((await ana.post(`/painel/p/${id}/enviar`, { eco0: '10' })).headers.get('location'), `/painel/p/${id}`);
  await ana.post(`/painel/p/${ids[0]}/reabrir`);
  assert.equal((await ana.post(`/painel/p/${ids[0]}/enviar`, { eco0: '11' })).headers.get('location'), `/painel/p/${ids[0]}`);
  assert.equal((await ana.post(`/painel/p/${ids[3]}/enviar`, { eco0: '12' })).headers.get('location'), '/plano');
  assert.equal(a.db.pedido(ids[3]).etapa, 'orcar'); assert.equal(a.db.pedido(ids[3]).itens[0].eco, 1200);
  const semSaldo = await ana.texto(`/painel/p/${ids[3]}`); assert.match(semSaldo, /ativar o plano/); assert.match(semSaldo, /value="enviar">Ativar o plano</); assert.doesNotMatch(semSaldo, />Enviar orçamento</); assert.ok(semSaldo.indexOf('orçamentos grátis') < semSaldo.indexOf('data-montar'), 'o aviso vem antes dos preços');

  await ana.post('/plano/pagar'); await ana.post('/plano/pagar');
  assert.equal(a.pix.criados, 1, 'não cobra duas vezes');
  assert.match(await ana.texto('/plano'), /Pague R\$\s490,00 com Pix/);
  assert.equal((await a.webhook('pix_1', 'errado')).status, 401);
  await a.webhook(); assert.equal(a.db.loja(ana.id).pago_ate, null, 'o aviso sozinho não libera');
  a.pix.status = 'PAID';
  await a.webhook(); await a.webhook();
  assert.equal(a.db.receita().n, 1); assert.ok(a.db.loja(ana.id).pago_ate > Date.now());
  await ana.post('/plano/pagar'); assert.equal(a.pix.criados, 1, 'quem já pagou não paga de novo');
  assert.equal((await ana.post(`/painel/p/${ids[3]}/enviar`, { eco0: '12' })).headers.get('location'), `/painel/p/${ids[3]}`);
  a.close();
});

test('leitura: limite por loja, falha devolvida, nova tentativa e arquivo errado', async () => {
  let modo = 'falha';
  const a = await subir({ env: { READS_TRIAL: '2' }, leitor: async () => {
    if (modo === 'falha') throw new Error('segredo interno');
    if (modo === 'pdf') throw new LeituraErro('x', 'Esse PDF é grande demais.');
    return { itens: modo === 'vazia' ? [] : [{ linha: '1 lápis', codigo: 'lapis-preto', nome: 'Lápis', qtd: 1 }], uso: { entrada: 10, saida: 5 } };
  } });
  const ana = await a.loja();
  const { id } = await a.mandar(ana.slug, [PNG]);
  const tela = await a.visita.texto(`/p/${id}`);
  assert.match(tela, /Tentar de novo/); assert.ok(!tela.includes('segredo interno'));
  assert.equal(a.db.loja(ana.id).leituras, 0, 'falha nossa não gasta');
  modo = 'pdf'; await a.visita.post(`/p/${id}/reler`); await a.fila.vazia();
  assert.match(await a.visita.texto(`/p/${id}`), /PDF é grande demais/);
  modo = 'boa'; await a.visita.post(`/p/${id}/reler`); await a.fila.vazia();
  assert.equal(a.db.pedido(id).etapa, 'revisando'); assert.equal(a.db.loja(ana.id).tokens_entrada, 10);
  modo = 'vazia'; const vazia = await a.mandar(ana.slug, [PNG]);
  assert.match(await a.visita.texto(`/p/${vazia.id}`), /Não encontramos itens/);
  assert.equal((await a.mandar(ana.slug, [PNG])).r.status, 400, 'acabou o limite');
  assert.match(await a.visita.texto(`/l/${ana.slug}`), /não está disponível agora/);
  assert.ok((await a.mandar(ana.slug, '1 lápis')).id, 'digitar continua valendo');
  await a.webhook();
  for (const ruim of [[Buffer.from('<svg onload=alert(1)>')], [PNG, PNG, PNG, PNG, PNG], [Buffer.concat([PNG, Buffer.alloc(5_000_001)])], []]) assert.equal((await a.mandar(ana.slug, ruim)).r.status, 400);
  assert.equal((await a.mandar(ana.slug, 'LISTA DE MATERIAL')).r.status, 400);
  a.close();
});

test('a papelaria corrige um item lido errado sem estragar o preço do outro', async () => {
  const a = await subir(); const ana = await a.loja();
  await ana.post('/precos', { 'eco:caderno-1': '10', 'comp:caderno-1': '20', 'eco:agenda': '30', 'comp:agenda': '' });
  const id = await a.pedir(ana.slug, '1 caderno\n1 estojo');
  await ana.post(`/painel/p/${id}/enviar`, { acao: 'salvar', eco0: '10,00', comp0: '20,00', nome0: 'Agenda escolar', qtd0: '2', eco1: '', comp1: '', falta1: '1' });
  const [agenda, estojo] = a.db.pedido(id).itens;
  assert.deepEqual([agenda.codigo, agenda.qtd, agenda.eco, agenda.comp, estojo.falta], ['agenda', 2, 3000, null, true]);
  assert.equal(a.db.precos(ana.id)['caderno-1'].eco, 1000); assert.equal(a.db.precos(ana.id).agenda.eco, 3000);
  await ana.post(`/painel/p/${id}/enviar`, { eco0: '30', nome0: 'Fichário grande', eco1: '', falta1: '1' });
  assert.equal(a.db.pedido(id).itens[0].eco, null, 'produto novo não herda o preço do antigo');
  await ana.post(`/painel/p/${id}/enviar`, { eco0: '35', nome0: 'Fichário grande', eco1: '', falta1: '1' });
  assert.equal(a.db.pedido(id).itens[0].codigo, 'proprio:fichario-grande');
  assert.match(await a.visita.texto(`/p/${id}`), /A papelaria não tem: Estojo/);
  a.close();
});

test('colar planilha', async () => {
  const a = await subir(); const ana = await a.loja();
  const r = await ana.post('/precos/colar', { colado: 'Produto\tEconômico\tCompleto\nTesoura sem ponta\t4,90\t14,90\nFichário azul; 35\nEstojo simples 12,50\nlinha sem preço' });
  assert.equal(r.status, 400); assert.match(await r.text(), /linha sem preço/);
  const p = a.db.precos(ana.id);
  assert.deepEqual([p.tesoura.eco, p.tesoura.comp, p['proprio:fichario-azul'].eco, p.estojo.eco], [490, 1490, 3500, 1250]);
  a.close();
});

test('orçamento vencido, contas, limpeza e administração', async () => {
  const a = await subir(); const ana = await a.loja();
  const id = await a.pedir(ana.slug, '1 caderno');
  await ana.post(`/painel/p/${id}/enviar`, { eco0: '10' });
  const velho = Date.now() - ((VALIDADE_DIAS + 1) * DAY + 1000);
  a.db.mudar(id, ['enviado'], (p) => { p.enviado_em = velho; });
  await a.visita.post(`/p/${id}/confirmar`, { versao: velho });
  assert.equal(a.db.pedido(id).etapa, 'enviado'); assert.match(await a.visita.texto(`/p/${id}`), /venceu/);

  assert.equal((await a.visita.get('/admin')).status, 401);
  const link = (await (await a.visita.post(`/admin/${ana.id}/redefinir`, {}, ADMIN)).text()).match(/\/redefinir\/[\w-]+/)[0];
  assert.match(await a.visita.texto('/admin', ADMIN), /Papelaria da Ana/);
  assert.equal((await a.visita.post(link, { senha: 'outra senha boa' })).status, 303);
  assert.equal((await a.visita.get(link)).status, 404); assert.equal((await ana.get('/painel')).status, 303, 'sessões antigas caem');
  assert.equal((await a.visita.post('/entrar', { email: 'ana@loja.com', senha: 'uma senha boa' })).status, 401);
  assert.equal((await a.visita.post('/entrar', { email: 'ANA@loja.com', senha: 'outra senha boa' })).status, 303);
  assert.equal((await a.visita.post(`/p/${id}/apagar`, {}, { 'sec-fetch-site': 'cross-site' })).status, 403);

  const { id: rascunho } = await a.mandar(ana.slug, [PNG]);
  a.db.purge(Date.now() + 3 * DAY); assert.equal(a.db.pedido(rascunho), undefined); assert.equal(a.db.arquivos(rascunho).length, 0); assert.ok(a.db.pedido(id));
  a.db.purge(Date.now() + 91 * DAY); assert.equal(a.db.pedido(id), undefined);
  a.close();
});

test('texto da família e da loja nunca vira código na página', async () => {
  const a = await subir(); const ana = await a.loja('x@x.com', '<script>alert(1)</script>');
  const id = await a.pedir(ana.slug, '1 <img src=x onerror=alert(2)>', { familia: '"><b>Ana</b>' });
  for (const [quem, p] of [[ana, '/painel'], [ana, `/painel/p/${id}`], [a.visita, `/p/${id}`], [ana, '/precos'], [a.visita, `/l/${ana.slug}`]]) {
    const t = await quem.texto(p); assert.ok(!/<script>alert|<img src=x|<b>Ana/.test(t), p);
  }
  a.close();
});

test('configuração, telefone, limite e páginas públicas', async () => {
  assert.throws(() => loadConfig({ SEASON_END: 'março' })); assert.throws(() => loadConfig({ ADMIN_PASSWORD: 'curta' })); assert.throws(() => loadConfig({ PRICE_CENTS: '1,5' }));
  assert.equal(loadConfig({}).priceCents, 49000);
  assert.deepEqual(['(11) 95555-0100', '+55 11 95555-0100', '011955550100', '95555-0100', 'abc'].map(lerWhatsapp), ['11955550100', '11955550100', '11955550100', null, null]);
  const l = createLimitador(); assert.ok(l.pode('a', 1)); assert.ok(!l.pode('a', 1)); assert.ok(l.pode('b', 1));
  const a = await subir({ payments: null, leitor: null, env: { PUBLIC_URL: 'https://tanalista.com.br/' } });
  for (const p of ['/', '/exemplo/', '/exemplo/app.js', '/exemplo/logica.js', '/privacidade', '/termos', '/saude', '/estilo.css', '/fontes.css', '/fonts/lexend.woff2', '/logica.js', '/criar-conta', '/entrar']) assert.equal((await a.visita.get(p)).status, 200, p);
  for (const p of ['/nada', '/constructor', '/p/xxxx', '/l/nao-existe', '/redefinir/abc']) assert.equal((await a.visita.get(p)).status, 404, p);
  const r = await a.visita.post('/criar-conta', { nome: 'Loja', whatsapp: '11955550100', email: 'a@a.com', senha: 'uma senha boa' });
  assert.match(r.headers.get('set-cookie'), /^__Host-sessao=.*Secure/);
  a.close();
});

test('sem a chave de leitura, nenhuma página promete ler foto', async () => {
  const semFoto = await subir({ leitor: null }); const comFoto = await subir({}); const ana = await semFoto.loja();
  for (const c of ['/', '/termos', '/privacidade', `/l/${ana.slug}`]) { const t = await (await semFoto.visita.get(c)).text(); assert.doesNotMatch(t, /leituras? de foto|manda a foto|Mande a foto|com a foto do lado|Anthropic|>false</, c); }
  for (const c of ['/plano', '/divulgar', '/listas']) assert.doesNotMatch(await ana.texto(c), /leituras? (de foto|usada)|mande a foto/, c);
  assert.match(await (await semFoto.visita.get(`/l/${ana.slug}`)).text(), /Google Lens/); assert.match(await (await comFoto.visita.get('/')).text(), /300 leituras de foto/);
  semFoto.close(); comFoto.close();
});

test('reiniciar no meio de uma leitura libera a nova tentativa e devolve a leitura', () => {
  const arquivo = join(mkdtempSync(join(tmpdir(), 'tnl-')), 'a.db');
  let db = openDb(arquivo); const loja = db.criarLoja({ nome: 'Loja', email: 'a@a.com', senha: 'x', whatsapp: '11955550100', endereco: '' });
  db.gastarLeitura(loja, 15); const id = db.criarPedido(loja, { arquivos: [{ tipo: 'image/png', bytes: PNG }] }); db.close();
  db = openDb(arquivo); assert.equal(db.pedido(id).etapa, 'erro'); assert.equal(db.loja(loja).leituras, 0); assert.equal(db.arquivos(id).length, 1); db.close();
});

test('cara da loja: logotipo, cor e horário aparecem para a família, e só o que é imagem entra', async () => {
  const a = await subir(); const ana = await a.loja(); const bia = await a.loja('bia@loja.com', 'Papelaria da Bia');
  const mandar = (quem, campos, arquivo) => { const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.set(k, v); if (arquivo) f.set('logo', new Blob([arquivo]), 'x'); return quem.post('/loja/aparencia', f); };
  const pagina = () => a.visita.texto(`/l/${ana.slug}`);
  assert.match(await pagina(), /cor-azul/); assert.doesNotMatch(await pagina(), /<img class="logo"/); assert.equal((await a.visita.get(`/l/${ana.slug}/logo`)).status, 404);
  assert.equal((await mandar(ana, { cor: 'roxo' }, PNG)).headers.get('location'), '/loja?salvo');
  assert.match(await pagina(), /cor-roxo/); const src = (await pagina()).match(/<img class="logo" src="([^"]+)"/)[1];
  const img = await a.visita.get(src); assert.equal(img.headers.get('content-type'), 'image/png'); assert.equal(img.headers.get('x-content-type-options'), 'nosniff'); assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);
  // Nem script disfarçado de imagem, nem PDF, nem cor inventada, nem arquivo enorme.
  for (const [campos, arquivo, erro] of [[{ cor: 'azul' }, '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>', /JPG, PNG ou WebP/], [{ cor: 'azul' }, '%PDF-1.4', /JPG, PNG ou WebP/], [{ cor: 'x" onload="1' }, null, /Escolha uma das cores/], [{ cor: 'constructor' }, null, /Escolha uma das cores/], [{ cor: 'azul' }, Buffer.concat([PNG, Buffer.alloc(1_100_000)]), /até 1 MB/]]) {
    const r = await mandar(ana, campos, arquivo); assert.equal(r.status, 400); assert.match(await r.text(), erro);
  }
  assert.match(await pagina(), /cor-roxo/); assert.equal((await mandar(a.visita, { cor: 'azul' })).status, 303); assert.match(await pagina(), /cor-roxo/, 'sem conta, nada muda');
  assert.match(await a.visita.texto(`/l/${bia.slug}`), /cor-azul/, 'a outra loja continua igual');
  // Mudar só a cor mantém o logotipo; a caixa tira.
  await mandar(ana, { cor: 'verde' }); assert.match(await pagina(), /cor-verde[\s\S]*<img class="logo"/); await mandar(ana, { cor: 'verde', sem_logo: '1' }); assert.doesNotMatch(await pagina(), /<img class="logo"/);
  await ana.post('/loja', { nome: 'Papelaria da Ana', whatsapp: '11955550100', endereco: 'Rua das Flores, 100', horario: 'segunda a sexta, 9h às 18h' });
  const t = await pagina(); assert.match(t, /Rua das Flores, 100/); assert.match(t, /segunda a sexta, 9h às 18h/); assert.match(t, /google\.com\/maps/);
  a.db.apagarLoja(ana.id); assert.equal(a.db.logo(ana.id), undefined);
  a.close();
});
