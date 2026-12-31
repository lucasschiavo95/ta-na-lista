import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { escreverTabela, lerTabela } from '../src/logica.js';
import { subir } from './_apoio.mjs';

const LISTA = '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n1 estojo\n';
const PRECOS = 'Caderno universitário 96 folhas; 10,00; 20,00\nTesoura sem ponta; 5,00\nEstojo simples; 15,00; 40,00';
const montar = async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja();
  await ana.post('/listas', { varias: LISTA }); const l = a.db.listas(ana.id)[0];
  const precos = Object.fromEntries(l.itens.flatMap((i, x) => [[`eco:${i.codigo}`, `${x + 1}0,00`], [`comp:${i.codigo}`, '']]));
  await ana.post('/precos', precos); await ana.post('/listas/na-hora', { na_hora: '1' });
  const comecar = async () => (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location').slice(3);
  const pedir = async (extra = {}) => { const id = await comecar(); await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '11 95555-0101', ...extra }); return id; };
  const faltar = (...codigos) => ana.post('/precos', { ...precos, ...Object.fromEntries(codigos.map((c) => [`falta:${c}`, '1'])) });
  return { a, ana, l, precos, comecar, pedir, faltar, codigos: l.itens.map((i) => i.codigo) };
};

test('produto em falta sai do orçamento na hora, sem perder o preço nem sair da lista', async () => {
  const { a, ana, l, comecar, pedir, faltar, codigos } = await montar(); const [caderno, tesoura, estojo] = codigos;
  await faltar(tesoura); assert.equal(a.db.precos(ana.id)[tesoura].falta, true); assert.equal(a.db.precos(ana.id)[tesoura].eco, 2000);
  assert.match(await ana.texto('/precos'), /1 produto em falta fica/);

  const rascunho = await comecar(); assert.equal((await a.visita.texto(`/p/${rascunho}`)).match(/A papelaria não tem este item agora/g).length, 1, 'a família fica sabendo antes de pedir');
  const id = await pedir(); const p = a.db.pedido(id); assert.equal(p.etapa, 'enviado', 'continua respondendo na hora');
  assert.deepEqual(p.itens.map((i) => Boolean(i.falta)), [false, true, false]); assert.equal(p.itens.some((i) => 'acabou' in i), false);
  const t = await a.visita.texto(`/p/${id}`); assert.match(t, /A papelaria não tem: Tesoura/); assert.match(t, /50,00/, '2 × 10 + 30, sem a tesoura');

  // Salvar a lista com um produto em falta não pode tirar o produto dela.
  assert.match(await ana.texto(`/listas/${l.id}`), /Em falta: não entra nos orçamentos/);
  await ana.post(`/listas/${l.id}`, { eco0: '10', comp0: '', eco1: '20', comp1: '', eco2: '30', comp2: '' });
  assert.equal(a.db.lista(ana.id, l.id).itens.length, 3); assert.equal(a.db.precos(ana.id)[tesoura].falta, true, 'mudar preço não mexe no estoque');
  await ana.post('/precos/colar', { colado: 'Tesoura sem ponta; 7,00' }); assert.equal(a.db.precos(ana.id)[tesoura].falta, true);

  await faltar(caderno, tesoura, estojo); assert.equal(a.db.pedido(await pedir()).etapa, 'orcar', 'sem nenhum item, a papelaria decide');
  await faltar(); assert.deepEqual(a.db.pedido(await pedir()).itens.map((i) => Boolean(i.falta)), [false, false, false], 'chegou: volta a aparecer');
  a.close();
});

test('item sem preço e em falta não trava a lista, e a papelaria pode desfazer no pedido', async () => {
  const { a, ana, l, pedir, precos, codigos } = await montar(); const t = codigos[1];
  await ana.post('/precos', { ...precos, [`eco:${t}`]: '' }); assert.match(await ana.texto('/listas/precos'), /Tesoura/);
  await ana.post('/precos', { ...precos, [`eco:${t}`]: '', [`falta:${t}`]: '1' });
  assert.doesNotMatch(await ana.texto('/listas/precos'), /Tesoura/); assert.match(await ana.texto('/listas'), /1 com todos os preços/);
  assert.equal(a.db.pedido(await pedir()).etapa, 'enviado');

  // Lista que já esperava orçamento quando o produto acabou.
  await ana.post('/listas/na-hora', {}); await ana.post('/precos', precos); const id = await pedir();
  await ana.post('/precos', { ...precos, [`falta:${t}`]: '1' }); assert.match(await ana.texto(`/painel/p/${id}`), /name="falta1" value="1" checked/);
  await ana.post(`/painel/p/${id}/enviar`, { eco0: '10', comp0: '', eco1: '20', comp1: '', eco2: '30', comp2: '', acao: 'salvar' });
  assert.doesNotMatch(await ana.texto(`/painel/p/${id}`), /name="falta1" value="1" checked/, 'vale o que ela marcou no pedido');
  assert.equal(l.itens.length, 3); a.close();
});

test('banco antigo ganha a coluna de estoque sem perder preço', () => {
  const arquivo = join(mkdtempSync(join(tmpdir(), 'estoque-')), 'x.db'); let db = openDb(arquivo);
  const id = db.criarLoja({ nome: 'Velha', email: 'v@x.com', senha: 'x', whatsapp: '11955550100', endereco: '' });
  db.guardarPrecos(id, [['tesoura', { nome: 'Tesoura', eco: 500, comp: null }]]); db.close();
  const cru = new DatabaseSync(arquivo); cru.exec('alter table precos drop column falta'); cru.close();
  db = openDb(arquivo); assert.deepEqual(db.precos(id).tesoura, { nome: 'Tesoura', eco: 500, comp: null, falta: false });
  db.guardarPrecos(id, [['tesoura', { nome: 'Tesoura', eco: 600, comp: null, falta: true }]]); assert.equal(db.precos(id).tesoura.falta, true); db.close();
});

test('copiar uma lista para outra turma, sem passar por cima de nenhuma', async () => {
  const { a, ana, l } = await montar(); const beto = await a.loja('beto@x.com', 'Beto');
  assert.equal((await beto.post(`/listas/${l.id}/copiar`, { escola: 'X', turma: 'Y' })).status, 404);
  assert.equal((await ana.post(`/listas/${l.id}/copiar`, { escola: 'Colégio A', turma: ' ' })).status, 400);
  const igual = await ana.post(`/listas/${l.id}/copiar`, { escola: 'colegio a', turma: '4º ANO' }); assert.equal(igual.status, 400); assert.match(await igual.text(), /já tem lista/);
  const r = await ana.post(`/listas/${l.id}/copiar`, { escola: 'Colégio A', turma: '5º ano' }); assert.equal(r.status, 303);
  const nova = r.headers.get('location'); assert.match(await ana.texto(nova), /Lista copiada/);
  await ana.post(nova.split('?')[0], { eco0: '10', comp0: '', falta0: '1', eco1: '20', comp1: '', eco2: '30', comp2: '' });
  assert.deepEqual(a.db.listas(ana.id).map((x) => [x.turma, x.itens.length]), [['4º ano', 3], ['5º ano', 2]], 'mudar a cópia não muda a original');
  a.close();
});

test('somar os itens: junta os pedidos, separa por opção e esconde o que já foi separado', async () => {
  const { a, ana, precos, codigos, pedir } = await montar(); await ana.post('/precos', { ...precos, [`comp:${codigos[0]}`]: '20,00' });
  const ids = [];
  for (const opcao0 of ['eco', 'comp', 'eco']) { const id = await pedir(); await a.visita.post(`/p/${id}/confirmar`, { versao: String(a.db.pedido(id).enviado_em), opcao0 }); ids.push(id); }
  assert.match(await ana.texto('/painel'), /Somar os itens de todos/);
  const linhas = async () => [...(await ana.texto('/painel/itens')).matchAll(/class="q">(\d+) ×<\/span><span>([^<]+)<small>([^<]+)</g)].map((m) => m.slice(1).join(' | '));
  assert.deepEqual(await linhas(), ['4 | Caderno universitário 96 folhas | Econômico, 2 pedidos', '2 | Caderno universitário 96 folhas | Completo, 1 pedido', '3 | Estojo | 3 pedidos', '3 | Tesoura sem ponta | 3 pedidos'].sort((x, y) => x.split(' | ')[1].localeCompare(y.split(' | ')[1], 'pt-BR')));
  await ana.post(`/painel/p/${ids[0]}/separar`, { sep0: '1', sep1: '1', acao: 'salvar' });
  assert.match((await linhas()).join('\n'), /^2 \| Caderno universitário 96 folhas \| Econômico, 1 pedido/);
  assert.equal((await a.visita.get('/painel/itens')).headers.get('location'), '/entrar'); a.close();
});

test('a tabela copiada volta igual, e os textos públicos só citam o que está ligado', async () => {
  const { a, ana } = await montar(); await ana.post('/precos/colar', { colado: `${PRECOS}\nMochila de rodinhas; ; 199,90` });
  const antes = a.db.precos(ana.id); const { linhas, erros } = lerTabela(escreverTabela(antes)); assert.deepEqual(erros, []);
  const com = Object.values(antes).filter((v) => v.eco !== null || v.comp !== null); assert.deepEqual(linhas, com.map(({ nome, eco, comp }) => ({ nome, eco, comp })));
  assert.match(await ana.texto('/precos'), /Copiar a minha tabela/);
  assert.doesNotMatch(await a.visita.texto('/privacidade'), /AbacatePay|Stripe/); assert.doesNotMatch(await a.visita.texto('/termos'), /Lê listas/);
  a.close();
});
