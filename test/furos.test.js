import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { total } from '../src/logica.js';
import { ADMIN, subir } from './_apoio.mjs';

const comLista = async (a, ana) => {
  await ana.post('/listas', { varias: '# Escola Sol | 3º ano\n4 cadernos universitários\n2 lápis pretos\n1 borracha\n1 estojo' }); const l = a.db.listas(ana.id)[0];
  a.db.guardarPrecos(ana.id, l.itens.map((i) => [i.codigo, { nome: i.nome, eco: 1000, comp: 2000 }])); a.db.responderNaHora(ana.id, true); return l;
};
const pedir = async (a, slug, lista) => { const id = (await a.visita.post(`/l/${slug}/lista`, { lista })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '11 95555-0101' }); return id; };

test('quem criou a conta sozinho pede o cadastro, a administração entra, e o acesso acaba quando alguém encerra', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const entrar = () => a.visita.post(`/admin/${ana.id}/montar`, { para: '/listas' }, ADMIN);
  assert.equal((await entrar()).status, 403, 'sem pedido, ninguém entra'); assert.match(await ana.texto('/painel'), /Quer que a gente cadastre\?/); assert.match(await ana.texto('/listas'), /Pedir o cadastro/);
  assert.equal((await ana.post('/loja/ajuda', { acao: 'pedir' })).headers.get('location'), '/listas#ajuda'); const depois = await ana.texto('/listas'); assert.match(depois, /id="ajuda"/); assert.match(depois, /em até 2 dias/);
  assert.match(await a.visita.texto('/admin', ADMIN), /Pediram o cadastro/); assert.match(await a.visita.texto(`/admin/${ana.id}`, ADMIN), /Pediu o cadastro em/);
  a.db.guardarNoAcervo([{ escola: 'Escola Lua', turma: '1º ano', itens: [{ linha: '1 cola', codigo: 'cola', nome: 'Cola', qtd: 1, coletivo: false }] }]); await a.visita.post(`/admin/${ana.id}/listas`, { escola: 'Escola Lua' }, ADMIN); assert.equal(a.db.listas(ana.id).length, 1);
  const r = await entrar(); assert.equal(r.status, 303); const nos = { cookie: r.headers.get('set-cookie').split(';')[0] };
  const tela = await a.visita.texto('/painel', nos); assert.match(tela, /Você está montando/); assert.doesNotMatch(await a.visita.texto('/loja', nos), /Apagar a conta|Trocar a senha/);
  await a.visita.post('/listas', { varias: '# Escola Sol | 3º ano\n1 estojo' }, nos); assert.equal(a.db.listas(ana.id).length, 2); assert.equal(a.db.acervo().length, 1, 'lista de conta que já era dela não vai para as guardadas');
  assert.doesNotMatch(await ana.texto('/painel'), /Você está montando/, 'a dona continua vendo a tela dela'); assert.equal((await a.visita.post(`/admin/${ana.id}/apagar`, {}, ADMIN)).status, 403);
  await ana.post('/loja/ajuda', { acao: 'encerrar' }); assert.equal((await a.visita.get('/painel', nos)).headers.get('location'), '/entrar'); assert.equal((await entrar()).status, 403); assert.equal((await ana.get('/painel')).status, 200);
  await ana.post('/loja/ajuda', { acao: 'pedir' }); await a.visita.post(`/admin/${ana.id}/terminei`, {}, ADMIN); assert.equal((await entrar()).status, 403); a.close();
});

test('plano terminado: a família fica sabendo antes de mandar a lista, e quem já tinha pedido é levado ao WhatsApp', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const l = await comLista(a, ana); a.db.liberarPlano(ana.id, Date.now() + 9e9); const id = await pedir(a, ana.slug, l.id);
  a.db.liberarPlano(ana.id, Date.now() - 1000);
  for (const u of [`/l/${ana.slug}`, `/l/${ana.slug}/t/escola-sol-3-ano`]) { const t = await a.visita.texto(u); assert.match(t, /não está recebendo listas por aqui/, u); assert.match(t, /Chamar no WhatsApp/); assert.doesNotMatch(t, /<textarea|name="lista"/, u); }
  const antes = a.db.pedidos(ana.id).length; for (const [u, b] of [[`/l/${ana.slug}/lista`, { lista: l.id }], [`/l/${ana.slug}`, { texto: '1 cola' }]]) assert.equal((await a.visita.post(u, b)).headers.get('location'), `/l/${ana.slug}`); assert.equal(a.db.pedidos(ana.id).length, antes);
  a.db.mudar(id, ['enviado'], (p) => { p.enviado_em -= 9 * 86_400_000; }); const t = await a.visita.texto(`/p/${id}`); assert.match(t, /venceu/); assert.doesNotMatch(t, /Pedir os preços de hoje/); await a.visita.post(`/p/${id}/renovar`); assert.equal(a.db.pedido(id).etapa, 'enviado');
  a.db.liberarPlano(ana.id, Date.now() + 9e9); assert.match(await a.visita.texto(`/l/${ana.slug}`), /Escolha a escola e a turma/); a.close();
  const b = await subir({ payments: null, leitor: null, env: { SEASON_END: '2020-01-01' } }); const bia = b.db.loja(b.db.criarLoja({ nome: 'Papelaria da Bia', email: 'b@b.com', senha: 'x', whatsapp: '11955550100', endereco: '' })); assert.match(await b.visita.texto(`/l/${bia.slug}`), /não está recebendo/, 'temporada acabou'); b.close();
});

test('duas telas abertas: salvar a mais antiga não desfaz o que a outra mudou', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const l = await comLista(a, ana); const oculto = (t, n) => new RegExp(`name="${n}" value="([^"]*)"`).exec(t)[1];
  const tela = Object.assign({ antes: oculto(await ana.texto(`/listas/${l.id}`), 'antes') }, ...l.itens.map((i, x) => ({ [`nome${x}`]: i.nome, [`qtd${x}`]: String(i.qtd), [`eco${x}`]: '10,00', [`comp${x}`]: '20,00' })));
  await ana.post(`/listas/${l.id}`, { ...tela, falta1: '1' }); const nomes = () => a.db.lista(ana.id, l.id).itens.map((i) => i.nome); const certos = nomes(); assert.equal(certos.length, 3);
  const r = await ana.post(`/listas/${l.id}`, { ...tela, qtd0: '5' }); assert.equal(r.status, 409); assert.match(await r.text(), /mudou em outra tela/); assert.deepEqual(nomes(), certos);
  a.db.liberarPlano(ana.id, Date.now() + 9e9); const id = await pedir(a, ana.slug, l.id); await a.visita.post(`/p/${id}/confirmar`, { versao: a.db.pedido(id).enviado_em });
  const ajuste = Object.assign({ versao: oculto(await ana.texto(`/painel/p/${id}/ajustar`), 'versao') }, ...a.db.pedido(id).itens.map((i, x) => ({ [`qtd${x}`]: String(i.qtd) })));
  assert.equal((await ana.post(`/painel/p/${id}/ajustar`, { ...ajuste, tirar0: '1' })).status, 303); const ficou = total(a.db.pedido(id), 'eco');
  const de = await ana.post(`/painel/p/${id}/ajustar`, { ...ajuste, qtd1: '3' }); assert.equal(de.status, 400); assert.match(await de.text(), /mudou em outra tela/); assert.equal(total(a.db.pedido(id), 'eco'), ficou); assert.equal(a.db.pedido(id).itens[0].saiu, true); a.close();
});

test('o econômico nunca fica mais caro que o completo, por onde quer que o preço entre', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const ver = (c) => { const { eco, comp } = a.db.precos(ana.id)[c]; return [eco, comp]; };
  await ana.post('/precos', { 'eco:estojo': '49,90', 'comp:estojo': '14,90' }); assert.deepEqual(ver('estojo'), [1490, 4990]);
  await ana.post('/precos/colar', { colado: 'Apontador com depósito; 9,00; 3,00' }); assert.deepEqual(ver('apontador'), [300, 900]);
  const id = await a.pedir(ana.slug, '1 estojo'); await ana.post(`/painel/p/${id}/enviar`, { eco0: '80,00', comp0: '20,00', qtd0: '1', nome0: 'Estojo' }); const [i] = a.db.pedido(id).itens; assert.deepEqual([i.eco, i.comp], [2000, 8000]); a.close();
});

test('a papelaria troca a própria senha, e os outros aparelhos saem da conta', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja('ana@loja.com'); const r0 = await a.visita.post('/entrar', { email: 'ana@loja.com', senha: 'uma senha boa' }); const outro = { cookie: r0.headers.get('set-cookie').split(';')[0] };
  assert.equal((await ana.post('/loja/senha', { atual: 'errada demais', nova: 'uma senha nova' })).status, 401); assert.equal((await ana.post('/loja/senha', { atual: 'uma senha boa', nova: 'curta' })).status, 400); assert.equal((await a.visita.get('/painel', outro)).status, 200);
  const r = await ana.post('/loja/senha', { atual: 'uma senha boa', nova: 'uma senha nova' }); assert.equal(r.status, 303); assert.equal((await a.visita.get('/painel', outro)).status, 303); assert.equal((await a.visita.get('/painel', { cookie: r.headers.get('set-cookie').split(';')[0] })).status, 200);
  assert.equal((await a.visita.post('/entrar', { email: 'ana@loja.com', senha: 'uma senha boa' })).status, 401); assert.equal((await a.visita.post('/entrar', { email: 'ana@loja.com', senha: 'uma senha nova' })).status, 303); a.close();
});

test('endereço quebrado é erro de quem pediu, não do site', async () => {
  const a = await subir({ payments: null, leitor: null }); const u = new URL(a.base); const ver = (path) => new Promise((ok) => { request({ host: u.hostname, port: u.port, path }, (r) => { r.resume(); ok(r.statusCode); }).end(); });
  assert.equal(await ver('//'), 400); assert.equal(await ver('/'), 200); a.close();
});
