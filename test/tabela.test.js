import test from 'node:test';
import assert from 'node:assert/strict';
import { subir } from './_apoio.mjs';
import { lerPlanilha, porExtenso } from '../src/tabela.js';

// Planilha de exemplo no formato que os sistemas de caixa exportam. Preços inventados.
const PLANILHA = `Código;Descrição;Un;Estoque;Preço Custo;Preço Venda
7891027112233;CAD UNIV CD 96F TILIBRA HAPPY;UN;34;9,90;18,90
7891027112240;CAD UNIV CD 96F JANDAIA;UN;12;7,50;13,90
7891027112257;CAD UNIV CD 10M 160F TILIBRA;UN;20;18,00;34,90
7891027112264;CAD BROCHURAO CD 96F FORONI;UN;15;8,00;15,90
7891360612345;LAPIS COR 24C FABER CASTELL;CX;8;32,00;54,90
7891360612352;LAPIS COR 24C MULTICOLOR;CX;10;12,00;22,90
7891360612369;LAPIS COR 12C FABER CASTELL;CX;18;16,00;27,90
7891360612376;LAP PRETO N2 FABER;UN;300;0,60;1,50
7891360612383;LAP PRETO N2 ECOLE CX C/144;CX;2;40,00;79,90
7891360612390;CANETA ESF BIC CRISTAL AZ;UN;120;0,80;1,90
7891360612391;CANETA ESF BIC CRISTAL PT;UN;120;0,80;1,90
7891360612406;CANETA ESF BIC CRISTAL AZ CX C/50;CX;3;38,00;75,00
7891360612413;BORR BCA MERCUR RECORD 40;UN;200;0,40;1,20
7891360612420;APONT C/DEP FABER;UN;45;3,00;6,90
7891360612437;COLA BCA 90G TENAZ;UN;40;2,90;6,50
7891360612444;COLA BAST 10G PRITT;UN;35;5,00;11,90
7891360612451;TESOURA S/PONTA MUNDIAL;UN;22;7,00;14,90
7891360612468;REGUA 30CM ACRIMET;UN;60;1,10;3,50
7891360612475;PAP SULFITE A4 75G CHAMEX 500F;PCT;50;22,00;31,90
7891360612482;MASSA MODELAR 12C ACRILEX;CX;30;4,00;8,90
7891360612499;TINTA GUACHE 6C ACRILEX;CX;16;5,00;9,90
7891360612505;MOCHILA C/RODINHAS SESTINI;UN;4;180,00;349,90
7891360612512;MOCHILA COSTAS XERYUS;UN;6;70,00;139,90
7891360612529;REFRIGERANTE LATA;UN;48;2,00;5,00
7891360612536;PASTA ABA ELAST OFICIO;UN;50;2,00;4,90
7891360612543;MARCA TXT AMARELO BIC;UN;50;1,90;4,50
7891360612550;SUPER BONDER 3G;UN;12;6,00;12,90`;
const resumo = (t, escolha) => { const r = lerPlanilha(t, escolha); return r.simples ? r.linhas.map((l) => `${l.nome} ${l.eco}/${l.comp}`) : r.grupos.map((g) => `${g.codigo} ${g.eco}/${g.comp}`); };

test('nomes abreviados viram o nome por extenso', () => {
  for (const [de, para] of [['CAD UNIV CD 96F', 'caderno universitario'], ['LAPIS COR 24C', '24 cores'], ['CANETA ESF BIC AZ', 'azul'], ['TESOURA S/PONTA', 'sem ponta'], ['BORR BCA', 'borracha branca'], ['CAD 10M 160F', '10 materias']]) assert.match(porExtenso(de), new RegExp(para), de);
});

test('planilha com código, estoque e custo: acha o nome e o preço de venda', () => {
  const r = lerPlanilha(PLANILHA); const g = Object.fromEntries(r.grupos.map((x) => [x.codigo, x]));
  assert.equal(r.simples, false); assert.deepEqual([r.colunas.nome, r.colunas.eco, r.colunas.certeza], [1, 5, true]);
  assert.deepEqual([g['caderno-1'].eco, g['caderno-1'].comp], [1390, 1890], 'duas marcas: a barata e a cara');
  assert.deepEqual([g['lapis-cor-24'].eco, g['lapis-cor-24'].comp], [2290, 5490]);
  assert.deepEqual([g['caneta-azul'].eco, g['caneta-azul'].comp, g['lapis-preto'].comp], [190, null, null], 'a caixa com 50 não vira preço de uma caneta');
  assert.deepEqual([g.mochila.eco, g.mochila.comp], [13990, null], 'mochila com rodinhas é outro produto');
  assert.equal(g['cola-bastao'].eco, 1190, 'a cola de 10 g serve para o pedido sem medida');
  assert.ok(r.outros.some((o) => o.nome === 'REFRIGERANTE LATA')); assert.equal(r.erros.length, 0);
});

test('outros formatos de planilha', () => {
  assert.deepEqual(resumo('001\tCANETA AZUL BIC\t0,80\t1,90\n002\tBORRACHA BRANCA\t0,40\t1,20'), ['caneta-azul 190/null', 'borracha 120/null']);
  assert.deepEqual(resumo('"cod","descricao","preco de venda"\n"1","CAD UNIV 96F","12,90"\n"2","LAPIS COR 24C","1.022,90"'), ['caderno-1 1290/null', 'lapis-cor-24 102290/null']);
  assert.deepEqual(resumo('CAD UNIV 96F TILIBRA    10    12,90\nLAP PRETO N2      20     1,50\nBORR BCA          5      1,20'), ['caderno-1 1290/null', 'lapis-preto 150/null', 'borracha 120/null']);
  assert.deepEqual(resumo('Caderno universitário;34;18,90\nEstojo;12;14,90'), ['caderno-1 1890/null', 'estojo 1490/null'], 'número inteiro no meio é estoque');
  assert.deepEqual(resumo('Estojo simples; 14,90; 49,90\nTesoura sem ponta;10;20'), ['Estojo simples 1490/4990', 'Tesoura sem ponta 1000/2000'], 'o jeito simples continua igual');
  assert.deepEqual(resumo(''), []); assert.deepEqual(resumo('\t\t\t\n;;;'), []);
});

test('nada é guardado antes de a papelaria conferir', async () => {
  const a = await subir(); const ana = await a.loja(); const inicio = JSON.stringify(a.db.precos(ana.id));
  const tela = await ana.post('/precos/colar', { colado: PLANILHA }); const html = await tela.text();
  assert.equal(tela.status, 200); assert.match(html, /Confira antes de guardar/); assert.match(html, /CAD UNIV CD 96F JANDAIA: 13,90/); assert.match(html, /REFRIGERANTE LATA/);
  assert.equal(JSON.stringify(a.db.precos(ana.id)), inicio);
  const campos = Object.fromEntries([...html.matchAll(/name="((?:eco|comp):[^"]+)"[^>]*value="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  assert.equal(campos['eco:caderno-1'], '13,90');
  const guardar = { colado: PLANILHA, acao: 'guardar', col_nome: '1', col_eco: '5', col_comp: '', ...campos, 'eco:caderno-1': '14,00', 'fora:mochila': '1' };
  assert.equal((await ana.post('/precos/colar', guardar)).status, 303);
  const p = a.db.precos(ana.id); assert.deepEqual([p['caderno-1'].eco, p['caderno-1'].comp, p.mochila?.eco ?? null, p['lapis-cor-24'].comp], [1400, 1890, null, 5490]);
  assert.equal(Object.values(p).some((v) => /REFRIG/.test(v.nome)), false);
  await ana.post('/precos/colar', { ...guardar, outros: '1' }); assert.equal(Object.values(a.db.precos(ana.id)).some((v) => /REFRIG/.test(v.nome)), true);
  a.close();
});

test('coluna errada: a papelaria escolhe outra, e coluna que não existe não derruba a tela', async () => {
  const a = await subir(); const ana = await a.loja();
  assert.match(await (await ana.post('/precos/colar', { colado: PLANILHA, col_nome: '1', col_eco: '4', col_comp: '5' })).text(), /value="7,50"/);
  const [titulo, ...linhas] = PLANILHA.split('\n'); const grande = (n) => [titulo, ...Array.from({ length: n }, (_, i) => linhas[i % linhas.length])].join('\n');
  const muitas = await ana.post('/precos/colar', { colado: grande(9000) }); assert.equal(muitas.status, 200); assert.match(await muitas.text(), /9\.?000 linhas lidas/);
  const demais = await ana.post('/precos/colar', { colado: grande(10_050) }); assert.equal(demais.status, 400); assert.match(await demais.text(), /Cole até 10\.000 linhas/);
  assert.match(await (await ana.post('/precos/colar', { colado: PLANILHA, col_nome: '77', col_eco: 'x' })).text(), /Nenhum material reconhecido/);
  a.close();
});

/* As listas pedem com um nome, e o sistema de caixa guarda com outro. */
const LISTA = '1 mochila escolar grande com rodinha\n1 tesoura para canhoto\n1 pincel redondo nº 6\n1 pasta polionda 4cm\n1 calculadora científica\n1 flauta doce\n1 estojo';
const SISTEMA = 'Descrição;Estoque;Preço Venda\nMOCHILA C/ROD LUXCEL;4;199,90\nMOCHILA C/RODINHAS SESTINI;4;349,90\nMOCHILA COSTAS XERYUS;4;139,90\nTESOURA CANHOTO MUNDIAL;4;19,90\nTESOURA PICOTAR;4;29,90\nPINC REDONDO N12 TIGRE;4;8,90\nPASTA POLIONDA 4CM AZ;4;9,90\nPASTA POLIONDA 2CM;4;7,90\nCALC CIENTIFICA CASIO CX C/20;1;1.900,00\nREFRIGERANTE LATA;9;5,00';

test('os itens das listas são achados na planilha pelo nome parecido, sem trocar o produto', async () => {
  const a = await subir(); const ana = await a.loja(); await ana.post('/listas', { varias: `# Colégio A | 4º ano\n${LISTA}` });
  const html = await (await ana.post('/precos/colar', { colado: SISTEMA })).text(); const item = (nome) => html.split('<div class="precos">').find((b) => b.startsWith(`<span><strong>${nome}`));
  const precos = (nome) => [...item(nome).matchAll(/name="(?:eco|comp):[^"]+"[^>]*value="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(precos('Mochila escolar grande com rodinha'), ['199,90', '349,90']); assert.doesNotMatch(item('Mochila escolar grande com rodinha'), /XERYUS/);
  assert.deepEqual(precos('Tesoura para canhoto'), ['19,90', '']); assert.deepEqual(precos('Pasta polionda 4cm'), ['9,90', '']);
  assert.deepEqual(precos('Pincel redondo nº 6'), ['', ''], 'o nº 12 é outro pincel: aparece só como parecido'); assert.match(item('Pincel redondo nº 6'), /Parecidos na planilha:<br>PINC REDONDO N12/);
  assert.deepEqual(precos('Calculadora científica'), ['', ''], 'caixa com 20 não é o preço de uma');
  assert.deepEqual(precos('Flauta doce'), ['', '']); assert.doesNotMatch(item('Flauta doce'), /Parecidos/);

  const campos = Object.fromEntries([...html.matchAll(/name="((?:eco|comp):[^"]+)"[^>]*value="([^"]*)"/g)].map((m) => [m[1], m[2]])); const flauta = Object.keys(campos).find((c) => /^eco:.*flauta/.test(c));
  const r = await ana.post('/precos/colar', { colado: SISTEMA, acao: 'guardar', ...campos, [flauta]: '25,00' }); assert.equal(r.status, 303);
  const lista = Object.fromEntries(a.db.listas(ana.id)[0].itens.map((i) => [i.nome, a.db.precos(ana.id)[i.codigo]])); assert.equal(lista['Mochila escolar grande com rodinha'].eco, 19990); assert.equal(lista['Flauta doce'].eco, 2500);
  assert.match(await ana.texto('/precos?salvo'), /ainda faltam 3 itens/); assert.match(await ana.texto('/listas/precos'), /Usar a planilha do sistema da loja/);
  a.close();
});
