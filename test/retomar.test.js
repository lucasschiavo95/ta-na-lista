// Orçamento que a família não confirmou: prazo à vista, lembrete e renovação.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY } from '../src/db.js';
import { prazo } from '../src/views.js';
import { subir } from './_apoio.mjs';

const montar = async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura' }); const [l] = a.db.listas(ana.id);
  const precos = (v) => ana.post('/precos', Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, v], [`comp:${i.codigo}`, '20']]))); await precos('10');
  const pedir = async (familia = 'Carla') => { const id = (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia, whatsapp: '11 95555-0101' }); return id; };
  const envelhecer = (id, dias) => a.db.mudar(id, ['enviado'], (p) => { p.enviado_em -= dias * DAY; p.pedido_em -= dias * DAY; });
  const enviar = (id) => ana.post(`/painel/p/${id}/enviar`, { acao: 'enviar' });
  const novos = async (desde) => (await (await ana.get(`/painel/novidades?desde=${desde}`)).json()).novos;
  return { a, ana, l, precos, pedir, envelhecer, enviar, novos };
};

test('prazo em palavras', () => {
  const agora = Date.parse('2027-01-10T15:00:00-03:00'); const p = (dias) => ({ etapa: 'enviado', enviado_em: agora - dias * DAY });
  assert.deepEqual([0, 4, 5, 6].map((d) => prazo(p(d), agora + 1000 * (d === 5 ? -1 : 0))), ['vale até 15/01', 'vence amanhã', 'vence hoje', 'venceu em 09/01']);
});

test('avisar, anotar a conversa e lembrar antes de vencer', async () => {
  const { a, ana, pedir, envelhecer, enviar } = await montar(); const id = await pedir(); await enviar(id);
  assert.match(await ana.texto('/painel'), /Falta avisar/); let t = await ana.texto(`/painel/p/${id}`); assert.match(t, /Avisar no WhatsApp/); assert.doesNotMatch(t, /Conversa aberta/);
  const antes = (await (await ana.get('/painel/novidades')).json()).atual; assert.deepEqual(await (await ana.post(`/painel/p/${id}/avisei`)).json(), { salvo: true });
  assert.notEqual((await (await ana.get('/painel/novidades')).json()).atual, antes, 'o outro computador atualiza o painel'); assert.doesNotMatch(await ana.texto('/painel'), /Falta avisar/);
  t = await ana.texto(`/painel/p/${id}`); assert.match(t, /Lembrar no WhatsApp/); assert.match(t, /Conversa aberta em/); assert.match(t, /\(Colégio A, 4º ano\) está guardado e os preços valem até/);
  envelhecer(id, 4); assert.match(await ana.texto('/painel'), /1 orçamento vence até amanhã/);
  // Corrigir e enviar de novo zera a anotação: a família ainda não viu os preços novos.
  await ana.post(`/painel/p/${id}/reabrir`); await enviar(id); assert.equal(a.db.pedido(id).avisado_em, null); assert.match(await ana.texto('/painel'), /Falta avisar/);
  await a.visita.post(`/p/${id}/confirmar`, { versao: String(a.db.pedido(id).enviado_em) }); assert.deepEqual(await (await ana.post(`/painel/p/${id}/avisei`)).json(), { salvo: false });
  await ana.post(`/painel/p/${id}/separar`, { acao: 'pronto', sep0: '1', sep1: '1' }); assert.match(await ana.texto('/painel'), /Falta avisar/); await ana.post(`/painel/p/${id}/avisei`); assert.match(await ana.texto(`/painel/p/${id}`), /Avisar de novo/); a.close();
});

test('a loja renova o vencido com os preços de hoje, sem gastar o teste', async () => {
  const { a, ana, l, precos, pedir, envelhecer, enviar } = await montar(); const id = await pedir(); await enviar(id); const envios = a.db.loja(ana.id).envios;
  await ana.post(`/painel/p/${id}/renovar`); assert.equal(a.db.pedido(id).itens[0].eco, 1000, 'antes de vencer não muda nada');
  envelhecer(id, 6); await precos('15'); assert.match(await ana.texto('/painel'), /id="vencidos"/); const t = await ana.texto(`/painel/p/${id}`); assert.match(t, /Renovar com os preços de hoje/); assert.doesNotMatch(t, /wa\.me\/55/, 'não manda a família para um orçamento vencido');
  await ana.post(`/painel/p/${id}/renovar`); const p = a.db.pedido(id); assert.deepEqual([p.etapa, p.itens[0].eco, a.db.loja(ana.id).envios], ['enviado', 1500, envios]); assert.match(await a.visita.texto(`/p/${id}`), /Confirmar pedido/);
  // Tudo em falta: não envia um orçamento vazio.
  envelhecer(id, 6); await ana.post('/precos', Object.fromEntries(l.itens.map((i) => [`falta:${i.codigo}`, '1']))); await ana.post(`/painel/p/${id}/renovar`);
  if (a.db.precos(ana.id)[l.itens[0].codigo].falta) assert.equal(a.db.pedido(id).etapa, 'orcar');
  const beto = await a.loja('beto@x.com', 'Beto'); for (const r of ['renovar', 'avisei']) { assert.equal((await beto.post(`/painel/p/${id}/${r}`)).status, 404); assert.equal((await a.visita.post(`/painel/p/${id}/${r}`)).headers.get('location'), '/entrar'); } a.close();
});

test('a família pede os preços de hoje: na hora, ou com aviso para a loja', async () => {
  const { a, ana, precos, pedir, envelhecer, enviar, novos } = await montar(); const id = await pedir(); await enviar(id); envelhecer(id, 6); await precos('12');
  assert.match(await a.visita.texto(`/p/${id}`), /Pedir os preços de hoje/); const desde = Date.now() - 1; await a.visita.post(`/p/${id}/renovar`);
  assert.equal(a.db.pedido(id).etapa, 'orcar'); assert.deepEqual((await novos(desde)).map((x) => x.titulo), ['Carla pediu preços novos']); assert.match(await ana.texto('/painel'), /Pediu preços novos/);
  await enviar(id); envelhecer(id, 6); await ana.post('/listas/na-hora', { na_hora: '1' }); await a.visita.post(`/p/${id}/renovar`); const p = a.db.pedido(id); assert.deepEqual([p.etapa, p.itens[0].eco], ['enviado', 1200]); assert.match(await a.visita.texto(`/p/${id}`), /Confirmar pedido/);
  await a.visita.post(`/p/${id}/renovar`); assert.equal(a.db.pedido(id).enviado_em, p.enviado_em, 'dentro do prazo, repetir não muda nada'); assert.equal((await a.visita.post('/p/nao-existe/renovar')).status, 404);
  // Quem foi atendido no balcão e pede de casa também gera aviso.
  const l = a.db.listas(ana.id)[0]; await ana.post('/listas/na-hora', {}); const b = (await ana.post('/balcao/lista', { lista: l.id })).headers.get('location').split('/').at(-1); await ana.post(`/balcao/${b}`, { familia: 'Rui' }); envelhecer(b, 6); const d2 = Date.now() - 1; await a.visita.post(`/p/${b}/renovar`); assert.deepEqual((await novos(d2)).map((x) => x.nome), ['Rui']); a.close();
});
