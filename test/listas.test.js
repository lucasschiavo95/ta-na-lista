import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { escreverListas, lerListas } from '../src/logica.js';
import { loadConfig } from '../src/config.js';
import { ADMIN, subir } from './_apoio.mjs';

const VARIAS = '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n\n# Colégio A | 10º ano\n1 agenda\n# Escola B | 1º ano\r\n1 estojo\r\n';
const escolher = async (a, slug, turma) => {
  const id = a.db.listas(a.db.lojaPorSlug(slug).id).find((l) => l.turma === turma).id;
  return (await a.visita.post(`/l/${slug}/lista`, { lista: id })).headers.get('location').slice(3);
};
const FAMILIA = { familia: 'Carla', whatsapp: '11 95555-0101' };

test('texto com várias listas: lê, aponta o que falta e volta igual', () => {
  const { listas, erros } = lerListas(`${VARIAS}# Sem turma\n1 cola\n# Escola C | 2º ano\n`);
  assert.deepEqual(listas.map((l) => [l.escola, l.turma, l.itens.length]), [['Colégio A', '4º ano', 2], ['Colégio A', '10º ano', 1], ['Escola B', '1º ano', 1]]);
  assert.equal(erros.length, 2);
  const volta = lerListas(escreverListas(listas)).listas;
  assert.deepEqual(volta.map((l) => l.itens.map((i) => [i.codigo, i.qtd])), listas.map((l) => l.itens.map((i) => [i.codigo, i.qtd])));
});

test('cadastrar, substituir, corrigir e isolar listas', async () => {
  const a = await subir(); const ana = await a.loja(); const beto = await a.loja('beto@x.com', 'Beto');
  assert.equal((await ana.post('/listas', { varias: VARIAS })).status, 303);
  assert.deepEqual(a.db.listas(ana.id).map((l) => l.turma), ['4º ano', '10º ano', '1º ano']);
  await ana.post('/listas', { escola: 'colegio a', turma: '4º Ano', itens: '3 cadernos universitários\n1 tesoura\n# x\n1 cola' });
  assert.equal(a.db.listas(ana.id).length, 3, 'mesma escola e turma substitui');
  const l = a.db.listas(ana.id)[0]; assert.equal(l.itens[0].qtd, 3);
  const ruim = await ana.post('/listas', { escola: 'X', turma: '', itens: '1 cola' }); assert.equal(ruim.status, 400); assert.match(await ruim.text(), /falta a escola ou a turma/);

  for (const [m, p] of [['get', `/listas/${l.id}`], ['post', `/listas/${l.id}`]]) assert.equal((await beto[m](p)).status, 404);
  await beto.post(`/listas/${l.id}/apagar`); assert.ok(a.db.lista(ana.id, l.id));
  assert.equal((await a.visita.post('/l/beto/lista', { lista: l.id })).status, 400);
  for (const p of ['/listas', `/listas/${l.id}`]) assert.equal((await a.visita.get(p)).headers.get('location'), '/entrar');

  await ana.post(`/listas/${l.id}`, { eco0: '10', comp0: '20', qtd0: '2', nome0: l.itens[0].nome, eco1: '5', comp1: '', falta2: '1', eco2: '', extra: '1 régua' });
  assert.deepEqual(a.db.lista(ana.id, l.id).itens.map((i) => i.codigo).slice(0, 2), ['caderno-1', 'tesoura']);
  assert.equal(a.db.precos(ana.id)['caderno-1'].eco, 1000);
  assert.equal(a.db.lista(ana.id, l.id).itens.some((i) => 'eco' in i), false, 'o preço fica só na tabela, para não envelhecer na lista');
  await ana.post(`/listas/${l.id}/apagar`); assert.equal(a.db.lista(ana.id, l.id), undefined);
  a.close();
});

test('resposta na hora só quando a loja quer, a lista é de escola e tudo tem preço', async () => {
  const a = await subir(); const ana = await a.loja(); const s = ana.slug;
  await ana.post('/listas', { varias: VARIAS });
  await ana.post('/precos', { 'eco:caderno-1': '10', 'comp:caderno-1': '20', 'eco:tesoura': '5', 'comp:tesoura': '' });
  const pedir = async (id, extra = {}) => { await a.visita.post(`/p/${id}/pedir`, { ...FAMILIA, ...extra }); return a.db.pedido(id).etapa; };
  assert.equal(await pedir(await escolher(a, s, '4º ano')), 'orcar', 'desligada por padrão');
  await ana.post('/listas/na-hora', { na_hora: '1' });
  assert.equal(await pedir(await escolher(a, s, '10º ano')), 'orcar', 'falta preço');
  assert.equal(await pedir(await escolher(a, s, '4º ano'), { extra: '1 tesoura' }), 'orcar', 'item escrito pela família');
  assert.equal(await pedir((await a.mandar(s, '1 caderno')).id), 'orcar', 'lista digitada');
  assert.equal(a.db.loja(ana.id).envios, 3);
  const id = await escolher(a, s, '4º ano'); assert.equal(await pedir(id), 'enviado');
  assert.match(await a.visita.texto(`/p/${id}`), /Seu orçamento ficou pronto/); assert.match(await ana.texto(`/painel/p/${id}`), /Respondido na hora/);
  for (let i = 0; i < 2; i++) assert.equal(await pedir(await escolher(a, s, '4º ano')), 'enviado');
  assert.equal(await pedir(await escolher(a, s, '4º ano')), 'orcar', 'o teste acabou: espera a loja');
  a.close();
});

test('guardar um pedido como lista não leva o que é da família', async () => {
  const a = await subir(); const ana = await a.loja();
  const { id } = await a.mandar(ana.slug, '1 caderno\n1 tesoura'); await a.visita.post(`/p/${id}/pedir`, { ...FAMILIA, tenho1: '1', extra: '1 presente da vovó' });
  const r = await ana.post(`/painel/p/${id}/guardar`, { escola: 'Colégio A', turma: '4º ano' }); assert.match(r.headers.get('location'), /^\/listas\//);
  const [l] = a.db.listas(ana.id); assert.deepEqual(l.itens.map((i) => [i.codigo, i.tenho]), [['caderno-1', false], ['tesoura', false]]); assert.ok(!JSON.stringify(l).includes('Carla'));
  a.close();
});

test('montar a loja para a papelaria: o acesso acaba quando ela cria a senha', async () => {
  const a = await subir(); const nova = { nome: 'Papel & Cia', whatsapp: '11955550100', email: 'dona@x.com' };
  assert.equal((await a.visita.post('/admin/nova', nova)).status, 401);
  assert.equal((await a.visita.post('/admin/nova', { ...nova, whatsapp: '1' }, ADMIN)).status, 400);
  assert.equal((await a.visita.post('/admin/nova', nova, ADMIN)).status, 303); assert.equal((await a.visita.post('/admin/nova', nova, ADMIN)).status, 400);
  const { id } = a.db.lojaPorEmail('dona@x.com');
  assert.equal((await a.visita.post(`/admin/${id}/montar`)).status, 401);
  const cookie = (await a.visita.post(`/admin/${id}/montar`, {}, ADMIN)).headers.get('set-cookie').split(';')[0]; const eu = { headers: { cookie }, redirect: 'manual' };
  assert.equal((await fetch(`${a.base}/listas`, eu)).status, 200);
  const link = (await (await a.visita.post(`/admin/${id}/redefinir`, {}, ADMIN)).text()).match(/\/redefinir\/[\w-]+/)[0];
  await a.visita.post(link, { senha: 'senha só da loja' });
  assert.equal((await fetch(`${a.base}/listas`, eu)).status, 303); assert.equal((await a.visita.post(`/admin/${id}/montar`, {}, ADMIN)).status, 403);
  const ana = await a.loja(); assert.equal((await a.visita.post(`/admin/${ana.id}/montar`, {}, ADMIN)).status, 403, 'quem criou a própria conta nunca abre o acesso');
  a.close();
});

test('nome de escola não vira código, e banco antigo ganha as colunas novas', async () => {
  const a = await subir(); const ana = await a.loja();
  await ana.post('/listas', { escola: '"><img src=x onerror=alert(1)>', turma: '<b>1</b>', itens: '1 cola' });
  for (const t of [await ana.texto('/listas'), await a.visita.texto(`/l/${ana.slug}`)]) assert.ok(!/<img src=x|<b>1/.test(t));
  a.close();
  const arquivo = join(mkdtempSync(join(tmpdir(), 'tnl-')), 'a.db'); let db = openDb(arquivo); const id = db.criarLoja({ nome: 'Loja', email: 'a@a.com', senha: 'x', whatsapp: '11955550100', endereco: '' }); db.close();
  const cru = new DatabaseSync(arquivo); cru.exec('alter table lojas drop column na_hora; alter table lojas drop column montagem; alter table pedidos drop column origem; drop table listas'); cru.close();
  db = openDb(arquivo); assert.equal(db.loja(id).na_hora, 0); assert.ok(db.guardarListas(id, lerListas(VARIAS).listas)); db.close();
});

test('o endereço de quem acessa vem só do cabeçalho escolhido', () => {
  const de = (v) => loadConfig({ TRUST_PROXY: v }).trustProxy;
  assert.deepEqual([de('0'), de(undefined), de('1'), de('x-real-ip'), de('qualquer')], ['', '', 'x-forwarded-for', 'x-real-ip', '']);
});

test('link da turma: abre direto na lista, circula pela família e não mostra o pedido de ninguém', async () => {
  const a = await subir(); const ana = await a.loja();
  await ana.post('/listas', { varias: `${VARIAS}# Escola B | 1 ano!\n1 lupa\n# Escola B | 2º ano\n1 cola\n` });
  const link = `/l/${ana.slug}/t/colegio-a-4-ano`; const pagina = await a.visita.texto(link);
  assert.match(pagina, /4º ano, Colégio A/); assert.match(pagina, /Tesoura sem ponta/); assert.equal(a.db.pedidos(ana.id).length, 0, 'abrir o link não cria pedido');
  // Quem recebe o link vê a prévia no WhatsApp sem gastar nada, e link de turma que saiu leva à escolha da escola.
  assert.equal((await a.visita.get(`/l/${ana.slug}/t/nao-existe`)).headers.get('location'), `/l/${ana.slug}`); assert.equal((await a.visita.get('/l/nao-existe/t/x')).status, 404);
  // Duas turmas que dariam o mesmo link: cada uma abre a sua.
  const iguais = a.db.listas(ana.id).filter((l) => l.escola === 'Escola B' && l.turma.startsWith('1')); assert.equal(iguais.length, 2);
  for (const l of iguais) { const da = await a.visita.texto(`/l/${ana.slug}/t/${l.id}`); assert.ok(da.includes(`value="${l.id}"`)); assert.ok((await ana.texto(`/listas/${l.id}`)).includes(`/t/${l.id}`)); }
  const id = await escolher(a, ana.slug, '4º ano'); await a.visita.post(`/p/${id}/pedir`, FAMILIA);
  const espera = await a.visita.texto(`/p/${id}`); const enviado = decodeURIComponent(espera.match(/wa\.me\/\?text=([^"]+)"/)[1]);
  assert.ok(enviado.includes(link)); assert.ok(!enviado.includes(id)); assert.doesNotMatch(enviado, /Carla/);
  // Lista digitada não é de turma nenhuma: não há o que repassar.
  assert.doesNotMatch(await a.visita.texto(`/p/${await a.pedir(ana.slug, '1 caderno')}`), /Ajude a turma/);
  a.close();
});

test('resumo do painel: conta o que foi enviado e soma só o que a família confirmou', async () => {
  const a = await subir(); const ana = await a.loja();
  assert.doesNotMatch(await ana.texto('/painel'), /Viraram pedido/);
  const [x, y] = [await a.pedir(ana.slug, '2 cadernos'), await a.pedir(ana.slug, '1 caderno')];
  for (const id of [x, y]) { a.db.mudar(id, ['orcar'], (p) => { p.itens.forEach((i) => { i.eco = 1000; i.comp = 1500; }); }); a.db.enviar(id); }
  await a.visita.post(`/p/${x}/confirmar`, { versao: a.db.pedido(x).enviado_em, opcao0: 'comp' });
  const t = (await ana.texto('/painel')).replace(/\s/g, ' ');
  assert.match(t, /Enviados<\/dt><dd>2</); assert.match(t, /Viraram pedido<\/dt><dd>1</); assert.match(t, /Soma<\/dt><dd>R\$ 30,00</);
  a.close();
});

test('aviso no balcão: só o que pede ação, uma vez, e só da própria loja', async () => {
  const a = await subir(); const ana = await a.loja(); const bia = await a.loja('bia@loja.com', 'Papelaria da Bia');
  const ver = async (quem, desde) => (await quem.get(`/painel/novidades?desde=${desde}`)).json();
  const antes = Date.now(); const x = await a.pedir(ana.slug, '2 cadernos\n1 tesoura'); await new Promise((ok) => { setTimeout(ok, 5); });
  const r = await ver(ana, antes); assert.deepEqual(r.novos, [{ id: `${x}-lista`, nome: 'Carla', link: `/painel/p/${x}`, titulo: 'Lista nova de Carla', texto: '2 itens' }]);
  assert.deepEqual((await ver(ana, r.agora)).novos, [], 'a mesma lista não avisa de novo'); assert.deepEqual((await ver(bia, antes)).novos, []); assert.deepEqual((await ver(ana, 'x')).novos, []);
  a.db.mudar(x, ['orcar'], (p) => { p.itens.forEach((i) => { i.eco = 1000; i.comp = 1500; }); }); a.db.enviar(x);
  const meio = Date.now(); assert.deepEqual((await ver(ana, antes)).novos, [], 'enviar o orçamento não avisa a própria loja');
  await a.visita.post(`/p/${x}/confirmar`, { versao: a.db.pedido(x).enviado_em, opcao0: 'eco', opcao1: 'eco' }); await new Promise((ok) => { setTimeout(ok, 5); });
  const [c, ...resto] = (await ver(ana, meio)).novos; assert.equal(resto.length, 0); assert.equal(c.titulo, 'Carla confirmou o pedido'); assert.match(c.texto, /^2 itens para separar, R\$\s30,00$/);
  a.close();
});

test('primeiros passos: a loja nova só é mandada divulgar depois de ter lista e preço', async () => {
  const a = await subir(); const ana = await a.loja(); const vez = async () => (await ana.texto('/painel')).match(/class="vez"[\s\S]*?class="botao" href="([^"]+)"/)[1];
  assert.equal(await vez(), '/listas');
  await ana.post('/listas', { escola: 'Colégio Modelo', turma: '4º ano', itens: '2 cadernos' }); assert.equal(await vez(), '/listas/precos');
  const { itens: [{ codigo }] } = a.db.listas(ana.id)[0]; a.db.guardarPrecos(ana.id, [[codigo, { nome: 'Caderno', eco: 500, comp: 900 }]]); assert.equal(await vez(), '/loja');
  a.db.mudarCor(ana.id, 'roxo'); assert.equal(await vez(), '/divulgar');
  await a.pedir(ana.slug, '1 caderno'); assert.doesNotMatch(await ana.texto('/painel'), /class="passos"/);
  assert.match(await a.visita.texto('/criar-conta?nome=%22%3E%3Cscript%3E&cor=%22x'), /value="&(#34|quot);&(#62|gt);&(#60|lt);script/); assert.doesNotMatch(await a.visita.texto('/criar-conta?cor=constructor'), /name="cor"/);
  a.close();
});
