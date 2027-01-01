import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { lerPlanilha } from '../src/tabela.js';
import { subir } from './_apoio.mjs';

// Como os sistemas de loja exportam, com o resultado escrito à mão: nome → [econômico, completo], em centavos.
const PLANILHAS = {
'tab, com código de barras e estoque':['Cód. Barras\tProduto\tUn\tEstoque\tPreço Venda\n7891027123456\tCADERNO UNIV 10MAT 160F\tUN\t12\t29,90\n7891360512345\tLAPIS COR 12 FABER\tCX\t30\t18,50',{'caderno univ 10mat 160f':[2990,null],'lapis cor 12 faber':[1850,null]}],
'ponto e vírgula, com custo, margem e venda':['SKU;Descricao;Preço de custo;Margem %;Preço de venda\n001;Cola branca 90g;2,10;80;3,78\n002;Tesoura sem ponta;3,00;100;6,00',{'cola branca 90g':[378,null],'tesoura sem ponta':[600,null]}],
'CSV americano, ponto decimal':['id,name,price\n1,Borracha branca,1.50\n2,Apontador com deposito,4.90\n3,Mochila de rodinha,189.90',{'borracha branca':[150,null],'apontador com deposito':[490,null],'mochila de rodinha':[18990,null]}],
'CSV com aspas e vírgula dentro':['"Produto","Preço"\n"Caderno brochurão, capa dura, 96 folhas","R$ 14,90"\n"Cola em bastão 20 g","R$ 1.234,50"',{'caderno brochurao, capa dura, 96 folhas':[1490,null],'cola em bastao 20 g':[123450,null]}],
'preço antes do nome':['Preço;Produto\n2,50;Lápis preto\n9,90;Régua 30 cm',{'lapis preto':[250,null],'regua 30 cm':[990,null]}],
'atacado e varejo':['Produto;Preço atacado;Preço varejo\nEstojo;10,00;14,90',{'estojo':[1490,null]}],
'preço e promoção':['Produto;Preço;Promoção\nEstojo;14,90;\nCompasso;19,90;15,90',{'estojo':[1490,null],'compasso':[1990,null]}],
'sem cabeçalho, tab':['Estojo simples\t14,90\nCompasso escolar\t19,90\t29,90',{'estojo simples':[1490,null],'compasso escolar':[1990,2990]}],
'com linhas de seção e total':['PAPELARIA CENTRAL LTDA\nTabela de preços - 02/01/2027\n\nProduto;Valor\nCADERNOS\nCaderno brochurão 96 folhas;14,90\nESCRITA\nLápis preto;1,50\nTotal de itens;2',{'caderno brochurao 96 folhas':[1490,null],'lapis preto':[150,null]}],
'preço zerado e vazio':['Produto;Preço\nEstojo;0,00\nCompasso;\nRégua 30 cm;3,50',{'regua 30 cm':[350,null]}],
'colado de PDF':['001 CADERNO UNIVERSITARIO 96F UN 18,90\n002 LAPIS PRETO HB UN 1,50\n003 COLA BASTAO 20G UN 6,90',{'caderno universitario 96f':[1890,null],'lapis preto hb':[150,null],'cola bastao 20g':[690,null]}],
'valor com R$ e espaço, milhar':['Produto | Preço\nMochila | R$ 1.189,90\nEstojo | R$14,9',{'mochila':[118990,null],'estojo':[1490,null]}],
'duas colunas de venda':['Produto;Preço econômico;Preço completo\nEstojo;14,90;49,90',{'estojo':[1490,4990]}],
'preço por caixa e unidade':['Produto;Preço unitário;Preço caixa\nLápis preto;1,50;180,00',{'lapis preto':[150,null]}],
'notas com data de alteração':['Código;Produto;NCM;Preço;Última alteração\n10;Caneta esferográfica azul;96081000;2,50;15/12/2026',{'caneta esferografica azul':[250,null]}],
};
const liso = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const ler = (t) => { const r = lerPlanilha(t); return r.linhas ?? [...new Map([...r.grupos.flatMap((g) => g.de), ...r.outros].map((d) => [d.nome, d])).values()]; };

test('quinze formatos de planilha: o preço de venda, no produto certo', () => {
  for (const [formato, [texto, certo]] of Object.entries(PLANILHAS)) assert.deepEqual(Object.fromEntries(ler(texto).map((l) => [liso(l.nome), [l.eco ?? null, l.comp ?? null]])), certo, formato);
});

test('planilha de 5 mil linhas é lida inteira', () => {
  for (const nome of ['Produto número', 'PRODUTO N']) assert.equal(ler(`Produto;Preço\n${Array.from({ length: 5000 }, (_, i) => `${nome} ${i};1,90`).join('\n')}`).length, 5000);
});

test('preço de atacado não chega à família', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const colado = 'Produto;Preço atacado;Preço varejo\nEstojo;10,00;14,90\nCola branca;3,00;5,90';
  const tela = await ana.texto('/precos'); assert.match(tela, /Colar de uma planilha/); const r = await ana.post('/precos/colar', { colado }); const html = await r.text(); assert.equal(r.status, 200, 'pede conferência antes de guardar'); assert.match(html, /14,90/); assert.doesNotMatch(html, /name="eco:estojo"[^>]*value="10,00"/); assert.equal(a.db.precos(ana.id).estojo?.eco ?? null, null); a.close();
});

test('no Railway, cada família tem o seu limite, mesmo sem TRUST_PROXY', () => {
  assert.deepEqual([{}, { RAILWAY_PROJECT_ID: 'x' }, { RAILWAY_PROJECT_ID: 'x', TRUST_PROXY: '0' }, { RAILWAY_PROJECT_ID: 'x', TRUST_PROXY: '' }].map((e) => loadConfig(e).trustProxy), ['', 'x-real-ip', '', 'x-real-ip']);
});
