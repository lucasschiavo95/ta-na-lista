import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerTabela, lerTexto } from '../src/logica.js';
import { subir } from './_apoio.mjs';

// Medida, tamanho da caixa e quantidade são coisas diferentes, e trocar uma pela outra multiplica o preço. Cada linha: o que a escola escreve | o que entra no orçamento.
const LINHAS = `300 folhas A4|1× Papel sulfite A4 (300 folhas)
500 folhas A4|1× Papel sulfite A4 (500 folhas)
1 pacote de folhas A4|1× Papel sulfite A4 (500 folhas)
1000 folhas de sulfite|2× Papel sulfite A4 (500 folhas)
Caderno universitário 10 matérias ........ 02|2× Caderno universitário 10 matérias
Caderno universitário 10 matérias ____ 02|2× Caderno universitário 10 matérias
Apontador com depósito	2|2× Apontador com depósito
Borracha branca     3|3× Borracha branca
Lápis preto nº 2|1× Lápis preto nº 2
1 caixa de giz de cera com 24|1× Giz de cera 24 cores
1 caixa de lápis de cor com 24 unidades|1× Lápis de cor 24 cores
1 caixa de 24 lápis de cor|1× Lápis de cor 24 cores
Lápis de cor (24)|1× Lápis de cor 24 cores
Lápis de cor 36|1× Lápis de cor 36 cores
24 lápis de cor|1× Lápis de cor 24 cores
12 lápis de cor|1× Lápis de cor 12 cores
12 canetinhas|1× Canetinha hidrográfica 12 cores
12 canetinhas hidrográficas coloridas|1× Canetinha hidrográfica 12 cores
2 lápis de cor|2× Lápis de cor 12 cores
2 caixas de lápis de cor 24 cores|2× Lápis de cor 24 cores
1 lápis de cor c/ 12|1× Lápis de cor 12 cores
30 cm de contact|1× Plástico adesivo transparente (metro)
50cm de TNT|1× TNT (metro)
2 m de TNT|2× TNT (metro)
1,5 m de TNT|2× TNT (metro)
1,5 metro de TNT azul|2× TNT (metro)
500 g de argila|1× Argila 500 g
1 kg de argila|1× Argila 1 kg
2 kg de argila|1× Argila 2 kg
250 ml de tinta guache|1× Tinta guache 250 ml
2 dúzias de lápis preto|24× Lápis preto nº 2
1 dezena de lápis preto|10× Lápis preto nº 2
1 caixa de lápis preto com 12 unidades|12× Lápis preto nº 2
1 cx c/ 12 lápis pretos|12× Lápis preto nº 2
2 caixas de lápis preto com 12|24× Lápis preto nº 2
1 caixa de lápis preto|1× Lápis preto nº 2
1 caixa de caneta azul com 50 unidades|50× Caneta esferográfica azul
1 pacote com 10 sacos plásticos 4 furos|10× Saco plástico 4 furos
1 pacote de EVA com 10 folhas|10× Folha de EVA
1 pacote de cartolina com 20 folhas|20× Cartolina
200 palitos de sorvete|2× Palitos de sorvete (100 un.)
50 folhas pautadas para fichário|1× Folhas pautadas para fichário (50 folhas)
100 folhas de papel vegetal|100× Papel vegetal A4
5 folhas de papel vegetal|5× Papel vegetal A4
2 cadernos de 1/4|2× Caderno brochura pequeno
1 caderno 1/4 capa dura|1× Caderno brochura pequeno
1 caderno 1/4 de desenho|1× Caderno 1/4 de desenho
1º trimestre: 2 cadernos|2× Caderno universitário 96 folhas
1º semestre - 1 estojo|1× Estojo
1 régua de 15 cm e 1 de 30 cm|1× Régua 15 cm + 1× Régua 30 cm
1 cola bastão 21g e 1 cola líquida 110g|1× Cola em bastão 21 g + 1× Cola branca 110 g
A lista poderá ser comprada em qualquer papelaria.|
O material deverá ser entregue na secretaria|
Os cadernos deverão ser encapados|
6 potes de tinta guache|6× Tinta guache (pote)
2 lápis preto nº 2 e 1 caixa de 12 lápis de cor|2× Lápis preto nº 2 + 1× Lápis de cor 12 cores
2 canetas hidrográficas pretas|2× Canetinha hidrográfica 12 cores
1 estojo com 24 lápis de cor|1× Lápis de cor 24 cores
1 caderno universitário 10 matérias 200 folhas|1× Caderno universitário 10 matérias
4 colas 90 g|4× Cola branca 90 g
1 pacote de sulfite colorido com 100 folhas|1× Papel sulfite A4 colorido (100 folhas)
3 pacotes de 100 folhas de sulfite|3× Papel sulfite A4 (100 folhas)
1 tubo de 40 g de cola bastão|1× Cola em bastão 40 g
20 folhas de papel almaço|2× Papel almaço (10 folhas)
1 caixa de massinha com 12|1× Massa de modelar 12 cores
1 guache 12 potes de 15ml|1× Tinta guache 15 ml
1 lápis nº 2|1× Lápis preto nº 2
1 pincel nº 12|1× Pincel chato nº 12
Pincel chato  12|1× Pincel chato nº 12
1 pincel chato nº  8|1× Pincel chato nº 8
150 cm de contact|2× Plástico adesivo transparente (metro)
1 caixa de lápis preto com borracha|1× Lápis preto nº 2
1 pacote de envelope plástico 4 furos com 50|50× Saco plástico 4 furos
1 pacote de saco plástico 4 furos|1× Saco plástico 4 furos
0,5 kg de argila|1× Argila 1 kg
3 m de contact|3× Plástico adesivo transparente (metro)
10 m de barbante|10× Barbante
1 estojo (deverá ter zíper)|1× Estojo
48 lápis de cor|1× Lápis de cor 48 cores
1 conjunto de canetinhas 24|1× Canetinha hidrográfica 24 cores
2 conjuntos de canetinhas|2× Canetinha hidrográfica 12 cores
EVA 10 folhas|1× Folha de EVA
30 folhas de papel dobradura|1× Papel dobradura (30 folhas)
Caderno de desenho - 1|1× Caderno de desenho grande`.split('\n').map((l) => l.split('|'));
const ler = (t) => lerTexto(t).map((i) => `${i.qtd}× ${i.nome}`).join(' + ');

test('medida não vira quantidade, e caixa de 24 cores não vira 24 caixas', () => {
  for (const [linha, certo] of LINHAS) assert.equal(ler(linha), certo, linha);
});

test('a lista copiada do site e colada de novo continua a mesma', () => {
  for (const [linha] of LINHAS) { const antes = lerTexto(linha); const volta = lerTexto(antes.map((i) => `${i.qtd} ${i.nome}`).join('\n')); assert.deepEqual(volta.map((i) => [i.qtd, i.codigo]), antes.map((i) => [i.qtd, i.codigo]), linha); }
});

test('preços escritos como no WhatsApp: dois valores, reais, igual e pontinhos', () => {
  const { linhas, erros } = lerTabela('Lápis preto - 1,50 / 2,50\ncola 90g 5,90 e 9,90\nestojo 15 reais\nBorracha = 2\nCaderno universitário........R$ 22,90\nRégua......2,00\nMochila 79,90');
  assert.deepEqual(erros, []); assert.deepEqual(linhas.map((l) => [l.nome, l.eco, l.comp]), [['Lápis preto', 150, 250], ['cola 90g', 590, 990], ['estojo', 1500, null], ['Borracha', 200, null], ['Caderno universitário', 2290, null], ['Régua', 200, null], ['Mochila', 7990, null]]);
});

const campos = (h) => Object.fromEntries([...h.matchAll(/<input[^>]*name="((?:eco|comp|qtd|nome)\d+|visto|antes)"[^>]*>/g)].map((m) => [m[1], (/value="([^"]*)"/.exec(m[0])?.[1] ?? '').replaceAll('&quot;', '"')]));
test('um pedido que esperava não leva a tabela de volta ao preço antigo', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const estojo = () => { const e = a.db.precos(ana.id).estojo; return [e.eco, e.comp]; };
  await ana.post('/precos', { 'eco:estojo': '10,00', 'comp:estojo': '20,00' }); const id = await a.pedir(ana.slug, '1 estojo\n1 cola'); await ana.post('/precos', { 'eco:estojo': '12,00', 'comp:estojo': '24,00' });
  const f = campos(await ana.texto(`/painel/p/${id}`)); assert.equal(f.eco0, '12,00', 'a lista ainda não foi respondida: vale o preço de hoje');
  await ana.post('/precos', { 'eco:estojo': '13,00', 'comp:estojo': '26,00' }); await ana.post(`/painel/p/${id}/enviar`, { ...f, eco1: '5,00', comp1: '8,00' });
  assert.deepEqual(estojo(), [1300, 2600]); const p = a.db.pedido(id); assert.equal(p.etapa, 'enviado'); assert.deepEqual(p.itens.map((i) => i.eco), [1300, 500]); assert.equal(a.db.precos(ana.id)['cola-branca'].eco, 500, 'o que foi digitado continua sendo lembrado');
  // Corrigir depois de enviado mostra o que a família viu, e não mexe na tabela.
  await ana.post('/precos', { 'eco:estojo': '15,00', 'comp:estojo': '30,00' }); await ana.post(`/painel/p/${id}/reabrir`); const g = campos(await ana.texto(`/painel/p/${id}`)); assert.equal(g.eco0, '13,00'); await ana.post(`/painel/p/${id}/enviar`, g); assert.deepEqual(estojo(), [1500, 3000]); assert.equal(a.db.pedido(id).itens[0].eco, 1300);
  // A tela de uma lista de escola, aberta antes do reajuste.
  await ana.post('/listas', { varias: '# Escola | 1º ano\n1 estojo\n1 tesoura' }); const l = a.db.listas(ana.id)[0]; const t = campos(await ana.texto(`/listas/${l.id}`)); await ana.post('/precos', { 'eco:estojo': '17,00', 'comp:estojo': '34,00' }); await ana.post(`/listas/${l.id}`, { ...t, eco1: '9,00' }); assert.deepEqual(estojo(), [1700, 3400]); assert.equal(a.db.precos(ana.id).tesoura.eco, 900); a.close();
});

test('duas pessoas no mesmo orçamento: cada uma muda só o que mexeu', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const id = await a.pedir(ana.slug, '2 estojos\n1 mochila\n1 cola'); const f = campos(await ana.texto(`/painel/p/${id}`)); const por = (v) => ana.post(`/painel/p/${id}/enviar`, { ...f, acao: 'salvar', ...v });
  await por({ eco0: '18,00', qtd0: '3', falta2: '1' }); await por({ eco1: '95,00', qtd1: '2', falta2: '1' }); const itens = a.db.pedido(id).itens; assert.deepEqual(itens.map((i) => [i.qtd, i.eco, i.falta]), [[3, 1800, false], [2, 9500, false], [1, null, true]]); a.close();
});

test('"Cad univ" na resposta do WhatsApp é o caderno universitário, e a divulgação avisa quando o plano acabou', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); await ana.post('/precos/colar', { colado: 'Cad univ 22,90\nproduto inventado 3,00' }); const p = a.db.precos(ana.id); assert.equal(p['caderno-1'].eco, 2290); assert.equal(p['proprio:produto-inventado'].eco, 300);
  assert.doesNotMatch(await ana.texto('/divulgar'), /não está recebendo/); a.db.liberarPlano(ana.id, Date.now() - 1000); assert.match(await ana.texto('/divulgar'), /não está recebendo listas/); assert.match(await ana.texto('/painel'), /As famílias veem só o seu WhatsApp/); a.close();
});
