// A equipe faz o pedido com o cliente na frente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DAY, openDb } from '../src/db.js';
import { PNG, subir } from './_apoio.mjs';

const montar = async (opcoes = { leitor: null }) => {
  const a = await subir(opcoes); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n1 estojo' }); const [l] = a.db.listas(ana.id);
  await ana.post('/precos', Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, '10'], [`comp:${i.codigo}`, '20']])));
  const id = (r) => r.headers.get('location').split('/').at(-1);
  const comecar = async () => id(await ana.post('/balcao/lista', { lista: l.id }));
  const orcar = async (campos = {}) => { const p = await comecar(); await ana.post(`/balcao/${p}`, campos); return p; };
  const fechar = (p, campos = {}) => ana.post(`/painel/p/${p}/fechar`, { versao: String(a.db.pedido(p).enviado_em), ...campos });
  const novos = async (desde) => (await (await ana.get(`/painel/novidades?desde=${desde}`)).json()).novos;
  return { a, ana, l, id, comecar, orcar, fechar, novos };
};

test('do papel ao pedido fechado, sem nome nem WhatsApp, e entregue na hora', async () => {
  const { a, ana, comecar, fechar, novos } = await montar(); const desde = Date.now() - 1000; const id = await comecar();
  assert.match(await ana.texto(`/balcao/${id}`), /O que o cliente já tem\?/);
  const r = await ana.post(`/balcao/${id}`, { tenho1: '1', qtd0: '3' }); assert.equal(r.headers.get('location'), `/painel/p/${id}`);
  let p = a.db.pedido(id); assert.deepEqual([p.etapa, p.familia, p.whatsapp, p.origem], ['enviado', 'Cliente do balcão', '', 'Colégio A, 4º ano']); assert.equal(a.db.loja(ana.id).envios, 2, 'conta no teste');
  const t = await ana.texto(`/painel/p/${id}`); assert.match(t, /R\$\s40,00/); assert.match(t, /R\$\s80,00/); assert.doesNotMatch(t, /wa\.me\/55\?|Mandar no WhatsApp/); assert.doesNotMatch(t, /Tesoura/);
  assert.equal((await ana.get(`/balcao/${id}`)).headers.get('location'), `/painel/p/${id}`);

  assert.equal((await fechar(id, { versao: '1' })).status, 409); assert.equal((await fechar(id, { opcao0: 'comp' })).status, 303);
  p = a.db.pedido(id); assert.equal(p.etapa, 'separar'); assert.deepEqual(p.itens.map((i) => i.opcao), ['comp', 'eco', 'eco']); assert.deepEqual(await novos(desde), [], 'a loja não é avisada do que ela mesma fez');
  assert.match(await ana.texto(`/painel/p/${id}`), /Já entreguei/); await ana.post(`/painel/p/${id}/entregar`); assert.equal(a.db.pedido(id).etapa, 'entregue'); a.close();
});

test('o cliente leva o papel e confirma de casa: aí a loja é avisada', async () => {
  const { a, ana, orcar, novos } = await montar(); const desde = Date.now() - 1000; const id = await orcar({ familia: 'Dona Lúcia', whatsapp: '(11) 95555-0101' });
  assert.match(await ana.texto(`/painel/p/${id}`), /wa\.me\/5511955550101/); assert.deepEqual(await novos(desde), []);
  const papel = await ana.texto(`/painel/p/${id}/papel`); assert.match(papel, /Orçamento de Dona Lúcia/); assert.match(papel, /<th scope="row">Total<\/th><td>R\$\s40,00<\/td><td>R\$\s80,00/); assert.match(papel, /data:image\/svg\+xml;base64/);
  assert.equal((await a.visita.get(`/painel/p/${id}/papel`)).headers.get('location'), '/entrar');
  await a.visita.post(`/p/${id}/confirmar`, { versao: String(a.db.pedido(id).enviado_em) }); assert.deepEqual((await novos(desde)).map((x) => x.titulo), ['Dona Lúcia confirmou o pedido']);
  assert.doesNotMatch(await ana.texto(`/painel/p/${id}`), /Já entreguei/); await ana.post(`/painel/p/${id}/entregar`); assert.equal(a.db.pedido(id).etapa, 'separar', 'só o que foi fechado na loja pula a separação');
  assert.equal((await ana.get(`/painel/p/${id}/papel`)).status, 303); a.close();
});

test('digitado, sem preço, com o teste usado e com erro', async () => {
  const { a, ana, id, orcar } = await montar();
  assert.equal((await ana.post('/balcao/lista', { lista: 'x' })).status, 400);
  const vazio = new FormData(); vazio.set('texto', 'bom dia'); assert.equal((await ana.post('/balcao', vazio)).status, 400);
  const f = new FormData(); f.set('texto', '2 mochilas de astronauta\n1 tesoura'); const p = id(await ana.post('/balcao', f));
  for (const [campos, erro] of [[{ tenho0: '1', tenho1: '1' }, /Deixe pelo menos um item/], [{ familia: 'A' }, /2 letras/], [{ whatsapp: '123' }, /Confira o WhatsApp/]]) { const r = await ana.post(`/balcao/${p}`, campos); assert.equal(r.status, 400); assert.match(await r.text(), erro); }
  await ana.post(`/balcao/${p}`, { acao: 'incluir', extra: '1 cola', familia: 'Rui' }); assert.equal(a.db.pedido(p).itens.length, 3); assert.match(await ana.texto(`/balcao/${p}`), /value="Rui"/);
  await ana.post(`/balcao/${p}`, {}); assert.equal(a.db.pedido(p).etapa, 'orcar'); assert.match(await ana.texto(`/painel/p/${p}`), /Ver o orçamento/);
  await ana.post(`/painel/p/${p}/enviar`, { eco0: '99', eco1: '10', eco2: '3', acao: 'enviar' }); assert.equal(a.db.pedido(p).etapa, 'enviado');
  await orcar(); await orcar(); assert.equal(a.db.loja(ana.id).envios, 0); const q = await orcar(); assert.equal(a.db.pedido(q).etapa, 'orcar'); assert.match(await ana.texto(`/painel/p/${q}`), /ativar o plano/);

  const meio = id(await ana.post('/balcao/lista', { lista: a.db.listas(ana.id)[0].id })); await ana.post(`/balcao/${p}/apagar`); assert.ok(a.db.pedido(p), 'descartar não apaga pedido de verdade'); await ana.post(`/balcao/${meio}/apagar`); assert.equal(a.db.pedido(meio), undefined); a.close();
});

test('confirmar por quem mandou pela página, orçamento vencido e outra loja', async () => {
  const { a, ana, l, orcar, fechar } = await montar(); await ana.post('/listas/na-hora', { na_hora: '1' });
  const id = (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '11 95555-0101' });
  assert.equal((await ana.get(`/balcao/${id}`)).status, 404, 'pedido da família não abre como atendimento'); assert.match(await ana.texto(`/painel/p/${id}`), /Confirmar pelo cliente/); assert.match(await ana.texto(`/painel/p/${id}/fechar`), /Orçamento de Carla/);
  assert.equal((await fechar(id)).status, 303); assert.equal(a.db.pedido(id).etapa, 'separar'); assert.match(await a.visita.texto(`/p/${id}`), /Pedido confirmado/);

  const v = await orcar(); a.db.mudar(v, ['enviado'], (p) => { p.enviado_em -= 6 * DAY; }); const r = await fechar(v); assert.equal(r.status, 409); assert.match(await r.text(), /venceu/); assert.equal((await ana.get(`/painel/p/${v}/papel`)).status, 303);
  const beto = await a.loja('beto@x.com', 'Beto'); const meu = await orcar(); // cada loja só mexe no que é dela
  for (const p of [`/balcao/${meu}`, `/painel/p/${meu}/fechar`, `/painel/p/${meu}/papel`]) assert.equal((await beto.get(p)).status, 404, p);
  for (const p of [`/balcao/${meu}`, `/balcao/${meu}/apagar`, `/painel/p/${meu}/fechar`]) assert.equal((await beto.post(p, { versao: '1' })).status, 404, p);
  assert.equal((await beto.post('/balcao/lista', { lista: l.id })).status, 400); for (const p of ['/balcao', `/balcao/${meu}`]) assert.equal((await a.visita.get(p)).headers.get('location'), '/entrar'); a.close();
});

test('foto no balcão: lê, volta para a mesma tela e deixa tentar de novo', async () => {
  let falha = true; const { a, ana, id } = await montar({ leitor: async () => { if (falha) throw new Error('fora do ar'); return { itens: [{ linha: '1 tesoura', codigo: 'tesoura', nome: 'Tesoura', qtd: 1, coletivo: false, tenho: false, eco: null, comp: null }], uso: { entrada: 1, saida: 1 } }; } });
  const f = new FormData(); f.append('fotos', new Blob([PNG]), 'x'); const p = id(await ana.post('/balcao', f)); await a.fila.vazia(); assert.match(await ana.texto(`/balcao/${p}`), /Não deu para ler/);
  falha = false; assert.equal((await ana.post(`/p/${p}/reler`)).headers.get('location'), `/balcao/${p}`); await a.fila.vazia(); assert.match(await ana.texto(`/balcao/${p}`), /O que o cliente já tem/); a.close();
});

test('banco antigo ganha a coluna do balcão', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'balcao-')), 'x.db'); let db = openDb(f); const loja = db.criarLoja({ nome: 'V', email: 'v@x.com', senha: 'x', whatsapp: '1', endereco: '' }); const id = db.criarPedido(loja, {}); db.close();
  const cru = new DatabaseSync(f); cru.exec('alter table pedidos drop column balcao'); cru.close(); db = openDb(f); assert.equal(db.pedido(id).balcao, 0); db.close();
});
