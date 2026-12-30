import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTabela, temMaterial, CATALOGO, centavos, codigoPara, lerLinha, lerResposta, lerTexto, precificar, preco, reconhecer, semPreco, tabelaInicial, total, usoColetivo } from '../src/logica.js';

test('reconhece os jeitos comuns de escrever cada item', () => {
  const casos = {
    '02 cadernos universitários 96 fls capa dura': ['caderno-1', 2],
    '1 caderno de desenho grande (48 folhas)': ['caderno-desenho', 1],
    '1 cx de lápis de cor c/ 24 cores': ['lapis-cor-24', 1],
    'Lápis de cor 12 cores': ['lapis-cor-12', 1],
    '4 lápis preto nº 2': ['lapis-preto', 4],
    '2 borrachas brancas': ['borracha', 2],
    '01 apontador com depósito': ['apontador', 1],
    '1 cola branca 90g': ['cola-branca', 1],
    '2 colas bastão': ['cola-bastao', 2],
    '1 tesoura sem ponta': ['tesoura', 1],
    '500 folhas de papel sulfite A4': ['sulfite', 1],
    '2 pacotes de sulfite 500 folhas': ['sulfite', 2],
    '3 canetas azuis': ['caneta-azul', 3],
    'Canetinha hidrocor 12 cores': ['caneta-hidro', 1],
    '1 giz de cera 12 cores': ['giz-cera-12', 1],
    '5 folhas de E.V.A. (cores variadas)': ['eva', 5],
    '2 EVA com glitter': ['eva-brilho', 2],
    '1 pasta com elástico': ['pasta-aba', 1],
    'Régua de 30 cm - 1 unidade': ['regua-30', 1],
    'Cartolina branca – 3': ['cartolina', 3],
    '1) 2 cadernos brochura': ['caderno-brochura', 2],
    '• 1 estojo': ['estojo', 1],
    '1 pincel nº 12': ['pincel', 1],
    '1 caneta para quadro branco': ['quadro-branco', 1],
    '1 (um) dicionário': ['dicionario', 1],
  };
  for (const [linha, esperado] of Object.entries(casos)) {
    const [item] = lerTexto(linha);
    assert.deepEqual([item?.codigo, item?.qtd], esperado, linha);
  }
});

test('todo nome do catálogo leva a ele mesmo, e os códigos não se repetem', () => {
  assert.equal(new Set(CATALOGO.map((i) => i.id)).size, CATALOGO.length);
  for (const { id, nome } of CATALOGO) assert.equal(reconhecer(nome), id, nome);
});

test('avisa só do que é de uso coletivo', () => {
  for (const t of ['4 rolos de papel higiênico', 'Álcool 70%', '1 pct copos descartáveis', 'giz de lousa', '2 pincéis para quadro branco', 'Refil de cola quente', 'Algodão']) assert.ok(usoColetivo(t), t);
  for (const t of ['1 giz de cera', 'papel sulfite', 'cola branca', '1 pincel nº 12', 'pasta com grampo', 'papel crepom', '1 lenço']) assert.ok(!usoColetivo(t), t);
  assert.equal(reconhecer('papel higiênico'), null);
});

test('ignora títulos e guarda o que não conhece', () => {
  const itens = lerTexto('LISTA DE MATERIAL 2027\n3º ano B\nUso individual:\n1 tablado de xadrez\n\n2 lápis preto; 1 borracha');
  assert.deepEqual(itens.map((i) => i.nome), ['Tablado de xadrez', 'Lápis preto nº 2', 'Borracha branca']);
  assert.equal(itens[0].codigo, 'proprio:tablado-de-xadrez');
  assert.equal(lerTexto('2 Tablados de xadrez')[0].codigo, itens[0].codigo, 'plural e singular dividem o preço');
  assert.equal(lerLinha('Caderno 96 folhas').qtd, 1);
});

test('texto copiado de um papel: linhas quebradas e tabela em colunas', () => {
  const ler = (l) => lerTexto(l).map((i) => `${i.qtd} ${i.nome}`);
  assert.deepEqual(ler('LISTA DE MATERIAL ESCOLAR 2027\n04 cadernos universitários capa dura,\n96 folhas (Português, Matemática,\nCiências e História)\n01 caderno de desenho espiral grande\n96 folhas\n01 caixa de lápis de cor com\n24 cores\n100 folhas de papel sulfite A4\n1 tesoura sem ponta (com\nnome gravado)\n01 pasta plástica com\nelástico\nPágina 1 de 2'),
    ['4 Caderno universitário 96 folhas', '1 Caderno de desenho grande', '1 Lápis de cor 24 cores', '1 Papel sulfite A4 (100 folhas)', '1 Tesoura sem ponta', '1 Pasta com aba elástico']);
  assert.deepEqual(ler('QUANT. MATERIAL\n02\nCadernos brochurão 96 folhas\n01\nEstojo\n12\nLápis preto nº 2'), ['2 Caderno brochurão 96 folhas', '1 Estojo', '12 Lápis preto nº 2']);
  assert.deepEqual(ler('2 cadernos,\n1 estojo,\n4 lápis'), ['2 Caderno universitário 96 folhas', '1 Estojo', '4 Lápis preto nº 2']);
});

test('listas do jeito que chegam pelo WhatsApp', () => {
  const ler = (l) => lerTexto(l).map((i) => `${i.qtd} ${i.nome}`);
  const casos = [
    ['*LISTA 2027 - 2º ANO*\nBom dia mamães! 😊\n✅ 12 lápis pretos nº2\n✅ dois tubos de cola bastão\nBeijos, Tia Cris', ['12 Lápis preto nº 2', '2 Cola em bastão']],
    ['2 cadernos universitários, 1 estojo, 4 lápis pretos e 1 tesoura', ['2 Caderno universitário 96 folhas', '1 Estojo', '4 Lápis preto nº 2', '1 Tesoura sem ponta']],
    ['4 cadernos universitários capa dura, 96 folhas (Português, Matemática)', ['4 Caderno universitário 96 folhas']],
    ['Lápis, borracha e apontador', ['1 Lápis preto nº 2', '1 Borracha branca', '1 Apontador com depósito']],
    ['2 canetas azuis, 1 preta e 1 vermelha', ['2 Caneta esferográfica azul', '1 Caneta esferográfica preta', '1 Caneta esferográfica vermelha']],
    ['2 pastas: 1 azul e 1 vermelha', ['2 Pasta plástica']],
    ['1 estojo c/ 2 divisórias', ['1 Estojo']], ['meia dúzia de lápis', ['6 Lápis preto nº 2']], ['1- 2 cadernos brochura', ['2 Caderno brochura pequeno']],
    ['1 jogo de canetinhas 12 cores, ponta fina', ['1 Canetinha hidrográfica 12 cores']],
    ['LIVROS DIDÁTICOS\nPortuguês - Ed. Moderna - ISBN 978-85-16-12345-6\nEntrega do material: 28/01\nObs.: não trazer mochila de rodinhas\nUniforme obrigatório', []],
    ['1 livro de história infantil', ['1 Livro de história infantil']],
  ];
  for (const [texto, certo] of casos) assert.deepEqual(ler(texto), certo, texto);
  assert.equal(temMaterial(lerTexto('oi quero comprar material')), false); assert.equal(temMaterial(lerTexto('1 brinquedo de encaixe')), true);
  assert.deepEqual(lerTabela('Estojo R$15\nMochila R$ 79 a R$ 199').linhas, [{ nome: 'Estojo', eco: 1500, comp: null }, { nome: 'Mochila', eco: 7900, comp: 19900 }]);
});

test('resposta estranha da IA não quebra nem inventa código', () => {
  for (const ruim of [null, 'oi', {}, { itens: 'x' }, { itens: [null, 3, { linha: 5 }, { linha: ' ' }] }]) assert.deepEqual(lerResposta(ruim), []);
  const [a, b, c] = lerResposta({ itens: [{ linha: '2 tesouras', nome: 'tesoura', qtd: '2', id: 'nao-existe' }, { linha: 'x'.repeat(900), qtd: -4 }, { linha: '1 cx cor', nome: 'caixa de cor', qtd: 1, id: 'lapis-cor-12' }] });
  assert.deepEqual([a.codigo, a.qtd], ['tesoura', 2]);
  assert.equal(b.qtd, 1); assert.ok(b.linha.length <= 160 && b.nome.length <= 120);
  assert.equal(c.codigo, 'lapis-cor-12');
});

test('contas do orçamento e memória de preços', () => {
  assert.deepEqual(['12,90', 'R$ 1.234,50', '12.9', '', 'abc', '0', '-3'].map(centavos), [1290, 123450, 1290, null, null, null, 300]);
  const precos = tabelaInicial();
  const pedido = { itens: precificar(lerTexto('2 borrachas\n1 tesoura\n1 atlas\n1 estojo'), precos) };
  assert.deepEqual(semPreco(pedido).map((i) => i.codigo), ['atlas']);
  pedido.itens[2].comp = 4000;
  assert.equal(preco(pedido.itens[2], 'eco'), 4000, 'um preço só vale para as duas opções');
  pedido.itens[3].tenho = true;
  assert.equal(total(pedido, 'eco'), 240 + 490 + 4000);
  assert.equal(total(pedido, 'comp'), 780 + 1490 + 4000);
  assert.equal(total(pedido, (i) => (i.codigo === 'tesoura' ? 'comp' : 'eco')), 240 + 1490 + 4000);
  pedido.itens[1].falta = true;
  assert.equal(total(pedido, 'eco'), 240 + 4000);
  precos.atlas = { nome: 'Atlas', eco: 4000, comp: null };
  assert.equal(precificar(lerTexto('atlas escolar'), precos)[0].eco, 4000);
});

test('listas de escolas de verdade: medida diferente é outro produto', () => {
  const casos = {
    '3 cadernos Brochurão, capa dura,com pauta, 80 folhas (MATEMÁTICA E INGLÊS)': [3, 'Caderno brochurão 80 folhas'],
    '01 Caderno brochurão pautado com 60 folhas capa de papel cartão supremo 250g/m²': [1, 'Caderno brochurão 60 folhas'],
    '100 folhas de papel A4 sulfite branco': [1, 'Papel sulfite A4 (100 folhas)'],
    '1 PACOTE DE SULFITE A4 BRANCO 500 FOLHAS (MARCA CHAMEX)': [1, 'Papel sulfite A4 (500 folhas)'],
    '2 pacotes de sulfite 100 folhas': [2, 'Papel sulfite A4 (100 folhas)'],
    '1000 folhas de sulfite': [2, 'Papel sulfite A4 (500 folhas)'],
    '20 folhas de papel almaço': [2, 'Papel almaço (10 folhas)'],
    '100 palitos de sorvete': [1, 'Palitos de sorvete (100 un.)'],
    '04 tintas guache cores: roxo e verde (250 ml)': [4, 'Tinta guache 250 ml'],
    '2 potes grandes de massa de modelar de 150g': [2, 'Massa de modelar 150 g'],
    '1 pasta catálogo A4 com 40 plásticos': [1, 'Pasta catálogo 40 plásticos'],
    '1 tela de pintura 30x50': [1, 'Tela para pintura 30 × 50'],
    '1 BLOCO DE CANSON A4 BRANCO 180 G': [1, 'Bloco canson A4'],
    'tubo de cola branca de 90 g': [1, 'Cola branca 90 g'],
    '1 cola branca 1000g': [1, 'Cola branca 1 kg'],
    '1 lápis de cor 48 cores': [1, 'Lápis de cor 48 cores'],
    '1 régua de 15 cm': [1, 'Régua 15 cm'], '1 régua plástica rígida (30cm)': [1, 'Régua 30 cm'],
    '1 pincel nº 8': [1, 'Pincel chato nº 8'],
    'canetas pretas de ponta porosa': [1, 'Caneta de ponta porosa'],
    '1 lápis grafite de cada - 2B/6B/8B': [1, 'Lápis grafite de cada - 2B/6B/8B'],
    '1 cola colorida com glitter': [1, 'Cola com glitter'], '1 tinta dimensional com glitter': [1, 'Tinta dimensional com glitter'],
  };
  for (const [linha, esperado] of Object.entries(casos)) { const [i] = lerTexto(linha); assert.deepEqual([i?.qtd, i?.nome], esperado, linha); }
  assert.deepEqual(lerTexto('MATERNAL II\nJardim I\nPré-escola\nINFANTIL 4'), []);
  // A IA pode escolher o código certo e ignorar a medida: a linha manda.
  const [ia] = lerResposta({ itens: [{ linha: '4 guache 250 ml', nome: 'tinta guache', qtd: 4, id: 'tinta-guache' }] });
  assert.equal(ia.codigo, 'proprio:tinta-guache-250-ml');
  assert.equal(codigoPara('Tinta guache 250 ml'), ia.codigo, 'a papelaria e a lista chegam ao mesmo preço');
});
