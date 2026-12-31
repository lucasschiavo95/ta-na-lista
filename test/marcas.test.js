import test from 'node:test';
import assert from 'node:assert/strict';
import { subir } from './_apoio.mjs';
import { linhaRepetida, marca } from '../src/logica.js';
import { acharMarca, lerPlanilha } from '../src/tabela.js';

test('marca tirada do nome da planilha, só quando é conhecida', () => {
  for (const [nome, certa] of [['LAPIS COR 24C FABER CASTELL', 'Faber-Castell'], ['LAP PRETO FABER', 'Faber-Castell'], ['CAD UNIV TILIBRA HAPPY', 'Tilibra'], ['CANETA BIC CRISTAL', 'Bic'], ['MOCHILA PRETA GRANDE', ''], ['CUBICO', '']]) assert.equal(acharMarca(nome), certa, nome);
  const g = (t) => lerPlanilha(`Descrição;Estoque;Preço\n${t}`).grupos[0];
  assert.deepEqual(g('CAD UNIV 96F JANDAIA;1;13,90\nCAD UNIV 96F TILIBRA;1;18,90').marcas, { eco: 'Jandaia', comp: 'Tilibra' });
  assert.deepEqual(g('CAD UNIV 96F JANDAIA;1;13,90\nCAD UNIV 96F TILIBRA;1;13,90').marcas, { eco: '', comp: '' }, 'duas marcas pelo mesmo preço: não promete nenhuma');
  assert.equal(marca({ eco: null, comp: 500, marcas: { eco: '', comp: 'Bic' } }, 'eco'), 'Bic', 'preço único leva a marca dele');
});

test('a família vê a marca, a equipe sabe qual separar, e o papel também mostra', async () => {
  const a = await subir(); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura sem ponta\n1 estojo' });
  await ana.post('/precos/colar', { colado: 'Caderno universitário; 13,90; 18,90\nTesoura sem ponta; 9,00\nEstojo; 15,00; 30,00' });
  const tela = await ana.texto('/precos/marcas'); assert.match(tela, /name="marca_eco:caderno-1"/); assert.match(tela, /name="marca_comp:caderno-1"/); assert.doesNotMatch(tela, /name="marca_comp:tesoura"/);
  assert.equal((await ana.post('/precos/marcas', { 'marca_eco:caderno-1': 'Jandaia', 'marca_comp:caderno-1': '<b>Tilibra</b>', 'marca_eco:tesoura': 'Mundial' })).status, 303);
  assert.deepEqual([a.db.precos(ana.id)['caderno-1'].eco, a.db.precos(ana.id).estojo.marcas], [1390, undefined]);
  await ana.post('/precos/marcas', { 'marca_eco:caderno-1': 'Jandaia', 'marca_comp:caderno-1': 'Tilibra' });
  await ana.post('/listas/na-hora', { na_hora: '1' });
  const r = await a.visita.post(`/l/${ana.slug}/lista`, { lista: a.db.listas(ana.id)[0].id }); const id = r.headers.get('location').split('/').pop(); await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '11955550101' });
  const orcamento = await a.visita.texto(`/p/${id}`); assert.match(orcamento, /Econômico: Jandaia<br>Completo: Tilibra/); assert.match(orcamento, /Tesoura sem ponta<small>Mundial<\/small>/); assert.match(orcamento, /<p>Estojo<\/p>/);
  assert.match(await ana.texto(`/painel/p/${id}/papel`), /Econômico: Jandaia/);
  const versao = a.db.pedido(id).enviado_em; await a.visita.post(`/p/${id}/confirmar`, { versao, opcao0: 'comp', opcao1: 'eco', opcao2: 'eco' });
  // Mudar a tabela depois não muda o que a família confirmou.
  await ana.post('/precos/marcas', { 'marca_eco:caderno-1': 'Outra', 'marca_comp:caderno-1': 'Outra' });
  assert.match(await ana.texto(`/painel/p/${id}`), /Completo: <b>Tilibra<\/b>/); assert.match(await ana.texto('/painel/itens'), /<b>Tilibra<\/b>, Completo/); assert.match(await a.visita.texto(`/p/${id}`), /<small>Tilibra<\/small>/);
  a.close();
});

test('mudar o preço à mão guarda a marca, e a planilha troca a marca quando sabe', async () => {
  const a = await subir(); const ana = await a.loja(); const ver = (c) => a.db.precos(ana.id)[c].marcas;
  await ana.post('/precos/colar', { colado: 'Caderno universitário; 13,90; 18,90\nEstojo; 15,00; 30,00' }); await ana.post('/precos/marcas', { 'marca_eco:caderno-1': 'Jandaia', 'marca_comp:caderno-1': 'Tilibra', 'marca_eco:estojo': 'Da casa' });
  await ana.post('/precos', { 'eco:caderno-1': '14,00', 'comp:caderno-1': '19,00' }); assert.deepEqual(ver('caderno-1'), { eco: 'Jandaia', comp: 'Tilibra' });
  const colado = 'Descrição;Estoque;Preço\nCAD UNIV 96F FORONI;1;12,00\nESTOJO SIMPLES;1;15,00\nREFRIGERANTE;1;5,00';
  await ana.post('/precos/colar', { colado, acao: 'guardar', col_nome: '0', col_eco: '2', col_comp: '', 'eco:caderno-1': '12,00', 'comp:caderno-1': '', 'eco:estojo': '15,00', 'comp:estojo': '' });
  assert.deepEqual(ver('caderno-1'), { eco: 'Foroni', comp: '' }); assert.equal(ver('estojo').eco, 'Da casa', 'mesmo preço, a marca escrita à mão fica');
  a.close();
});

test('a linha da lista só aparece quando diz algo que o nome não diz', () => {
  const some = (linha, nome, qtd = 1) => linhaRepetida({ linha, nome, qtd });
  assert.ok(some('1 canetinha 12 cores', 'Canetinha hidrográfica 12 cores')); assert.ok(some('2 canetas azuis', 'Caneta esferográfica azul', 2)); assert.ok(some('1 sulfite A4 500 folhas', 'Papel sulfite A4 (500 folhas)'));
  assert.ok(!some('1 cola branca', 'Cola branca 90 g'), 'a escola não pediu 90 g'); assert.ok(!some('1 agenda', 'Agenda escolar')); assert.ok(!some('1 caderno capa dura', 'Caderno universitário 96 folhas')); assert.ok(!some('3 lápis de cor 24 cores', 'Lápis de cor 24 cores', 1));
});
