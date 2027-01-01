import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerTexto } from '../src/logica.js';
import { subir } from './_apoio.mjs';

// Listas inteiras em oito formatos, com o resultado escrito à mão. "1 ?giz" aceita qualquer nome com "giz"; "? Marca-texto", qualquer quantidade.
const LISTAS = {
'tabela quantidade|unidade|material':[`COLÉGIO MODELO
RELAÇÃO DE MATERIAIS - 3º ANO - 2027
QTDE UNID. DESCRIÇÃO DO MATERIAL
04 UN CADERNO UNIVERSITÁRIO CAPA DURA 96 FLS
01 UN CADERNO DE DESENHO GRANDE 96 FLS
02 CX LÁPIS DE COR 12 CORES
01 CX GIZ DE CERA 12 CORES
06 UN LÁPIS PRETO Nº 2
03 UN BORRACHA BRANCA MACIA
02 UN APONTADOR COM DEPÓSITO
01 PCT PAPEL SULFITE A4 C/ 500 FLS
02 TB COLA BASTÃO 20G
01 FR COLA LÍQUIDA 90G
01 UN TESOURA S/ PONTA
01 UN RÉGUA 30CM
02 FL CARTOLINA BRANCA
01 UN PASTA PLÁSTICA C/ ELÁSTICO
01 RL FITA CREPE
TOTAL DE ITENS: 15`,
['4 Caderno universitário 96 folhas','1 Caderno de desenho grande','2 Lápis de cor 12 cores','1 Giz de cera 12 cores','6 Lápis preto nº 2','3 Borracha branca','2 Apontador com depósito','1 Papel sulfite A4 (500 folhas)','2 Cola em bastão 20 g','1 Cola branca 90 g','1 Tesoura sem ponta','1 Régua 30 cm','2 Cartolina','1 Pasta com aba elástico','1 Fita crepe']],
'por matéria':[`Lista 5º ano B - Escola Estrela
LÍNGUA PORTUGUESA
1 caderno brochurão 96 folhas
1 minidicionário
MATEMÁTICA:
1 caderno brochurão 96 folhas
1 caderno quadriculado
1 jogo de esquadros, 1 transferidor e 1 compasso
ARTE
1 bloco canson A4
1 caixa de tinta guache com 6 cores
2 pincéis (nº 8 e nº 12)
CIÊNCIAS
1 caderno brochurão 96 folhas
GEOGRAFIA
1 atlas geográfico
EDUCAÇÃO FÍSICA
1 garrafa de água
INGLÊS
1 caderno brochura pequeno
USO DIÁRIO
1 estojo completo
4 canetas (2 azuis, 1 preta, 1 vermelha)
1 corretivo em fita
2 marca-textos`,
['1 Caderno brochurão 96 folhas','1 Minidicionário da língua portuguesa','1 Caderno brochurão 96 folhas','1 Caderno quadriculado','1 Jogo de esquadros','1 Transferidor 180°','1 Compasso','1 Bloco canson A4','1 Tinta guache 6 cores','2 ?pinc','1 Caderno brochurão 96 folhas','1 Atlas geográfico','1 Garrafa de água','1 Caderno brochura pequeno','1 Estojo','2 Caneta esferográfica azul','1 Caneta esferográfica preta','1 Caneta esferográfica vermelha','1 Corretivo em fita','2 Marca-texto']],
'infantil, com texto corrido':[`Maternal II - 2027
Queridas famílias, segue a lista do material para o ano letivo.
01 - Agenda da escola (será entregue no 1º dia)
02 - 1 pacote de folhas sulfite A4 branca (500 folhas)
03 - 2 potes de massinha de modelar
04 - 1 caixa de giz de cera jumbo com 12 cores
05 - 1 tinta para pintura a dedo
06 - 3 folhas de EVA (cores variadas)
07 - 1 tela para pintura 20x30
08 - 1 camiseta velha para pintura
09 - 2 caixas de lenço de papel
10 - 1 toalhinha de mão com nome
11 - 1 brinquedo pedagógico
12 - 100 palitos de sorvete coloridos
Trazer na primeira semana de aula.
Qualquer dúvida estamos à disposição!`,
['1 ?agenda','1 Papel sulfite A4 (500 folhas)','2 ?massa','1 ?giz','1 Tinta para pintura a dedo','3 Folha de EVA','1 Tela para pintura 20 × 30','1 ?camiseta','2 ?lenço','1 ?toalhinha','1 ?brinquedo','1 Palitos de sorvete (100 un.)']],
'colada do WhatsApp':[`Oi, boa tarde! Lista da Laura 1º ano 😊
✅ 5 cadernos brochura grande 96fls
✅ 1 cx lápis de cor 24
✅ 1 cx canetinha 12
✅ 4 lapis preto
✅ 2 borracha
✅ 1 apontador
✅ 2 cola bastao grande
✅ 1 tesoura sem ponta
✅ 1 mochila de rodinha
✅ 1 estojo duplo
✅ 1 pct sulfite
❌ uniforme já comprei
Pode me passar o valor? Obrigada!!`,
['5 Caderno brochurão 96 folhas','1 Lápis de cor 24 cores','1 Canetinha hidrográfica 12 cores','4 Lápis preto nº 2','2 Borracha branca','1 Apontador com depósito','2 Cola em bastão','1 Tesoura sem ponta','1 ?mochila de rodinha','1 ?estojo','1 Papel sulfite A4 (500 folhas)']],
'médio, vírgulas':[`1ª série do Ensino Médio
Caderno universitário de 10 matérias ou fichário; canetas azul, preta e vermelha; lápis, borracha e apontador; régua 30 cm; calculadora científica; 1 pacote de papel almaço pautado; marca-texto (2 cores); pen drive.`,
['1 Caderno universitário 10 matérias','1 Caneta esferográfica azul','1 Caneta esferográfica preta','1 Caneta esferográfica vermelha','1 Lápis preto nº 2','1 Borracha branca','1 Apontador com depósito','1 Régua 30 cm','1 ?calculadora científica','1 Papel almaço (10 folhas)','? Marca-texto','1 ?pen drive']],
'quantidade no fim em coluna':[`MATERIAL	QUANTIDADE
Caderno universitário 1 matéria 96 folhas	6
Caderno de cartografia	1
Lápis de cor 12 cores	1
Lápis preto HB	5
Caneta esferográfica azul	3
Borracha	2
Cola branca 110 g	1
Papel sulfite A4 pct 100 fls	2
Pasta catálogo 20 plásticos	1
Fita adesiva transparente larga	1
Clips pct	1`,
['6 Caderno universitário 96 folhas','1 Caderno de desenho grande','1 Lápis de cor 12 cores','5 Lápis preto nº 2','3 Caneta esferográfica azul','2 Borracha branca','1 Cola branca 110 g','2 Papel sulfite A4 (100 folhas)','1 Pasta catálogo 20 plásticos','1 Fita adesiva transparente','1 ?clips']],
'creche, higiene':[`BERÇÁRIO – ENXOVAL E MATERIAL
Higiene pessoal:
- 1 pomada para assaduras
- 2 pacotes de fraldas (mensal)
- 3 pacotes de lenços umedecidos
- 1 escova de cabelo
Material pedagógico:
- 2 rolos de fita crepe 18mm x 50m
- 1 rolo de papel kraft
- 5 folhas de papel color set (sendo 2 vermelhas, 3 azuis)
- 1 pincel trincha 2"
- 1/2 kg de argila
- 1 metro de TNT vermelho
- 2 placas de EVA com glitter
- 1 cola glitter com 6 unidades`,
['1 ?pomada','2 ?fraldas','3 ?lenços','1 ?escova','2 Fita crepe','1 Papel pardo','5 Papel color set','1 ?trincha','1 ?argila','1 TNT (metro)','2 Folha de EVA com brilho','1 Cola com glitter']],
'numerada com ponto':[`1. 2 cadernos grandes capa dura 96 folhas costurados
2. 1 caderno meia pauta
3. 10 lápis grafite
4. 1 caixa de lápis de cor (24 cores) de boa qualidade
5. 1 caixa de canetas hidrográficas (24 cores)
6. 2 tubos de cola branca 90 g
7. 1 tesoura escolar sem ponta
8. 50 folhas de papel sulfite A4 colorido
9. 10 sacos plásticos grossos 4 furos
10. 1 pasta com grampo
11. 1 livro de história infantil
12. 1 bloco de post-it`,
['2 ?cadernos grandes','1 ?meia pauta','10 Lápis preto nº 2','1 Lápis de cor 24 cores','1 Canetinha hidrográfica 24 cores','2 Cola branca 90 g','1 Tesoura sem ponta','1 Papel sulfite A4 colorido (50 folhas)','10 Saco plástico 4 furos','1 Pasta com grampo trilho','1 ?livro','1 Bloco de notas adesivas']],
};
const liso = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

test('oito formatos de lista: nenhum item a menos, e nenhum título vira item', () => {
  for (const [formato, [texto, quer]] of Object.entries(LISTAS)) {
    const sobra = lerTexto(texto).map((i) => `${i.qtd} ${i.nome}`);
    for (const q of quer) { const x = sobra.findIndex((s) => (q.startsWith('? ') ? s.endsWith(q.slice(2)) : q.includes('?') ? s.startsWith(`${q.split(' ')[0]} `) && liso(s).includes(liso(q.split('?')[1])) : s === q)); assert.ok(x >= 0, `${formato}: faltou ${q} em ${sobra.join(', ')}`); sobra.splice(x, 1); }
    assert.deepEqual(sobra, [], formato);
  }
});

test('o que vem antes dos dois-pontos: matéria sai, produto fica', () => {
  const ler = (t) => lerTexto(t).map((i) => `${i.qtd} ${i.nome}`).join(' + ');
  for (const [linha, certo] of [['Português: 2 cadernos brochura', '2 Caderno brochura pequeno'], ['História e Geografia', ''], ['MATEMÁTICA / CIÊNCIAS:', ''], ['Cola: 2 bastão', '2 Cola em bastão'], ['Cadernos: 2 brochurão e 1 de desenho', '2 Caderno brochurão 96 folhas + 1 Caderno de desenho grande'], ['Canetas: 2 azuis, 1 preta', '2 Caneta esferográfica azul + 1 Caneta esferográfica preta'], ['Trazer 2 cadernos', '2 Caderno universitário 96 folhas'], ['1 livro de história', '1 Livro de história'], ['Caderno de matemática', '1 Caderno universitário 96 folhas'], ['Borracha: 02', '2 Borracha branca'], ['Trazer nome em todos os itens', '']]) assert.equal(ler(linha), certo, linha);
});

test('"válido até o dia 15" vale o dia 15 inteiro, em Brasília', async () => {
  const { prazo, vencido } = await import('../src/views.js');
  for (const hora of ['00:01', '09:00', '20:59', '21:01', '23:59']) { const p = { etapa: 'enviado', enviado_em: Date.parse(`2027-02-10T${hora}:00-03:00`) }; const as = (q) => Date.parse(`2027-02-${q}:00-03:00`); assert.equal(vencido(p, as('15T23:59')), false, hora); assert.equal(prazo(p, as('15T00:01')), 'vence hoje', hora); assert.equal(vencido(p, as('16T00:00')), true, hora); }
});

test('depois da temporada, ninguém cria uma conta que não funcionaria', async () => {
  const a = await subir({ payments: null, leitor: null, env: { SEASON_END: '2020-01-01' } }); assert.match(await a.visita.texto('/criar-conta'), /A temporada terminou/); const r = await a.visita.post('/criar-conta', { nome: 'Papelaria', whatsapp: '11955550100', email: 'x@y.com', senha: 'uma senha boa' }); assert.equal(r.status, 403); assert.equal(a.db.lojaPorEmail('x@y.com'), undefined); a.close();
});
