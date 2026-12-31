import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { subir } from './_apoio.mjs';
import { lerListas, lerTexto, separarTurmas, tituloDeTurma } from '../src/logica.js';
import { montarLinhas } from '../src/pdf.js';

test('título de turma, escrito de vários jeitos, e o que não é título', () => {
  for (const [linha, turma] of [['LISTA DE MATERIAL 2027 – 4º ANO – ENSINO FUNDAMENTAL I', '4º ano'], ['1o ano', '1º ano'], ['1ª série do Ensino Médio', '1ª série do Ensino Médio'], ['LISTA DE MATERIAIS - MATERNAL II', 'Maternal II'], ['Educação Infantil – Infantil 4', 'Infantil 4'], ['PRÉ II', 'Pré II'], ['G4', 'G4'], ['6º ano A', '6º ano A'], ['2º ANO B - ENSINO FUNDAMENTAL', '2º ano B'], ['6º, 7º e 8º ANOS', '6º, 7º e 8º anos'], ['Colégio Exemplo - 5º ano', '5º ano']]) assert.equal(tituloDeTurma(linha), turma, linha);
  for (const linha of ['2 cadernos para o 4º ano', '1 livro 4º ano', 'Caderno de caligrafia 4º ano', '04 cadernos universitários', 'Os alunos do 4º ano devem trazer o material na primeira semana', 'Português: Editora Exemplo, 4º ano, ISBN 978', '10 anos', 'Material de uso individual']) assert.equal(tituloDeTurma(linha), null, linha);
});

test('o texto do arquivo vira uma lista por turma, e o título repetido na outra página não divide', () => {
  const r = separarTurmas('COLÉGIO EXEMPLO DO BAIRRO\nLISTA DE MATERIAL\n1º ANO\n2 cadernos brochura\n1 estojo\n1º ANO\n1 tesoura\n2º ANO\n1 mochila');
  assert.deepEqual(r.map((t) => [t.escola, t.turma]), [['Colégio Exemplo do Bairro', '1º ano'], ['Colégio Exemplo do Bairro', '2º ano']]); assert.match(r[0].texto, /tesoura/); assert.doesNotMatch(r[0].texto, /mochila/);
  assert.deepEqual(separarTurmas('2 cadernos\n1 estojo').map((t) => [t.escola, t.turma]), [['', '']]);
  assert.equal(separarTurmas('')[0].texto, '');
  assert.deepEqual(lerTexto('Rua das Flores, 100. Tel. (11) 5555-0100\nwww.exemplo.com.br\nCEP 01000-000\n1 fone de ouvido\nfone de ouvido').map((i) => i.nome), ['Fone de ouvido', 'Fone de ouvido'], 'endereço e telefone não são material');
});

test('os pedaços do PDF viram linhas, também em tabela e em duas colunas', () => {
  const p = (str, x, y, w = str.length * 5) => ({ str, width: w, height: 10, transform: [10, 0, 0, 10, x, y] });
  assert.deepEqual(montarLinhas([p('2', 10, 100, 5), p('cadernos', 18, 100), p('1 estojo', 10, 85)]), ['2 cadernos', '1 estojo']);
  assert.deepEqual(montarLinhas([p('1', 10, 100), p('Caderno brochura', 60, 100), p('4', 300, 100), p('2', 10, 85), p('Tesoura', 60, 85), p('1', 300, 85)]), ['4 Caderno brochura', '1 Tesoura'], 'o primeiro número é a ordem');
  assert.deepEqual(montarLinhas([p('Caderno com o nome do aluno', 60, 105), p('02', 10, 99), p('na capa', 60, 93), p('01', 10, 70), p('Estojo', 60, 70)]), ['02 Caderno com o nome do aluno na capa', '01 Estojo'], 'número no meio de uma célula de duas linhas');
  const duas = Array.from({ length: 5 }, (_, i) => [p(`${i + 1} cadernos`, 10, 200 - i * 15), p(`${i + 1} estojos`, 300, 200 - i * 15)]).flat();
  assert.deepEqual(montarLinhas(duas).slice(0, 6), ['1 cadernos', '2 cadernos', '3 cadernos', '4 cadernos', '5 cadernos', '1 estojos']);
});

const CABECA = '<style>body{font:14px Arial}table{border-collapse:collapse;width:100%}td{border:1px solid;padding:4px}.pag{break-after:page}</style><h1>COLÉGIO EXEMPLO DO BAIRRO</h1><p>Rua das Flores, 100. Tel. (11) 5555-0100</p>';
const RODAPE = '<p>Todo o material deve ter o nome do aluno.</p><p>Início das aulas: 01/02/2027</p>';
const VARIAS = `${CABECA}${[['1º ANO', ['04 cadernos brochura 96 folhas', '01 caixa de lápis de cor 24 cores', '01 tesoura sem ponta (com nome gravado)', '02 colas em bastão']], ['2º ANO', ['05 cadernos brochura 96 folhas', '01 régua 30 cm']], ['3º ANO', ['06 cadernos universitários', '01 mochila', '01 dicionário']]].map(([t, l]) => `<div class="pag"><h2>LISTA DE MATERIAL 2027 – ${t} – ENSINO FUNDAMENTAL</h2><h3>MATERIAL DE USO INDIVIDUAL</h3><ul>${l.map((i) => `<li>${i}</li>`).join('')}</ul>${RODAPE}</div>`).join('')}`;
const TABELA = `${CABECA}<h2>4º ANO</h2><table><tr><td>Item</td><td>Descrição</td><td>Quantidade</td></tr>${[['Caderno universitário 96 folhas', 6], ['Lápis preto nº 2', 4], ['Apontador com depósito', 1], ['Borracha branca', 2]].map(([i, q], x) => `<tr><td>${x + 1}</td><td>${i}</td><td>${q}</td></tr>`).join('')}</table>`;
const COLUNAS = `${CABECA}<h2>5º ANO</h2><div style="columns:2">${['2 cadernos universitários', '1 estojo', '4 lápis pretos nº 2', '1 borracha branca', '1 tesoura sem ponta', '1 mochila', '1 agenda', '2 colas em bastão', '1 régua 30 cm', '1 apontador com depósito'].map((i) => `<div>${i}</div>`).join('')}</div>`;

test('a família abre o PDF da escola, e a loja abre vários de uma vez', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); const b = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {});
  try {
    const f = await b.newPage(); const pdf = async (html) => { await f.setContent(html); return f.pdf({ format: 'A4' }); };
    const arquivo = async (name, html) => ({ name, mimeType: 'application/pdf', buffer: typeof html === 'string' ? await pdf(html) : html });
    const [varias, tabela, colunas, foto] = [await arquivo('listas.pdf', VARIAS), await arquivo('4-ano.pdf', TABELA), await arquivo('5-ano.pdf', COLUNAS), await arquivo('foto.pdf', '<svg width="300" height="300"><circle cx="99" cy="99" r="80"/></svg>')];
    const ruim = await arquivo('ruim.pdf', Buffer.from('isto não é um PDF'));

    const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); const erros = []; const foi = [];
    p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (/Content Security/.test(m.text())) erros.push(m.text()); }); p.on('request', (r) => { if (/pdf/.test(r.url()) || r.method() === 'POST') foi.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await p.goto(`${a.base}/l/${ana.slug}`); assert.deepEqual(foi, [], 'o leitor não pesa em quem não usa');
    const abrir = (arq) => p.setInputFiles('.do-pdf input[type=file]', arq); const aviso = p.locator('.do-pdf [role=status]');

    await abrir(varias); await p.getByRole('button', { name: '2º ano' }).click();
    assert.equal(await p.inputValue('#texto'), '05 cadernos brochura 96 folhas\n01 régua 30 cm'); assert.match(await aviso.textContent(), /2 itens encontrados, 2º ano/);
    await abrir(foto); await aviso.filter({ hasText: 'é uma foto' }).waitFor(); await abrir(ruim); await aviso.filter({ hasText: 'não abriu' }).waitFor();
    assert.match(await p.inputValue('#texto'), /régua/, 'arquivo ruim não apaga o que já estava escrito');
    await abrir(tabela); await aviso.filter({ hasText: '4 itens encontrados, 4º ano' }).waitFor(); assert.match(await p.inputValue('#texto'), /^6 Caderno universitário 96 folhas/);
    assert.equal(foi.some((r) => r.startsWith('POST')), false, 'o arquivo não sai do aparelho');
    await p.getByRole('button', { name: 'Continuar' }).click(); await p.waitForURL('**/p/*'); const id = p.url().split('/').pop();
    assert.deepEqual(a.db.pedido(id).itens.map((i) => [i.codigo, i.qtd]), [['caderno-1', 6], ['lapis-preto', 4], ['apontador', 1], ['borracha', 2]]);

    const i = ana.cookie.indexOf('='); await c.addCookies([{ name: ana.cookie.slice(0, i), value: ana.cookie.slice(i + 1), url: a.base }]); await p.goto(`${a.base}/listas`); await p.click('text=Cadastrar várias, ou abrir os PDFs');
    await p.setInputFiles('[data-varias] input[type=file]', [varias, tabela, colunas, foto]); const loja = p.locator('[data-varias] [role=status]'); await loja.filter({ hasText: '5 turmas encontradas em 3 arquivos' }).waitFor(); assert.match(await loja.textContent(), /“foto\.pdf” é uma foto/);
    const lidas = lerListas(await p.inputValue('#varias')); assert.deepEqual(lidas.listas.map((l) => [l.escola, l.turma, l.itens.length]), [['Colégio Exemplo do Bairro', '1º ano', 4], ['Colégio Exemplo do Bairro', '2º ano', 2], ['Colégio Exemplo do Bairro', '3º ano', 3], ['Colégio Exemplo do Bairro', '4º ano', 4], ['Colégio Exemplo do Bairro', '5º ano', 10]]);
    await p.getByRole('button', { name: 'Cadastrar listas' }).click(); await p.waitForURL('**/listas'); assert.equal(a.db.listas(ana.id).length, 5);
    assert.deepEqual(erros, []);
  } finally { await b.close(); a.close(); }
});

test('os arquivos do site vão compactados para quem aceita, e iguais para quem não aceita', async () => {
  const a = await subir(); const r = await fetch(`${a.base}/estilo.css`, { headers: { 'accept-encoding': 'gzip' } }); const s = await fetch(`${a.base}/estilo.css`, { headers: { 'accept-encoding': 'identity' } });
  assert.equal(r.headers.get('content-encoding'), 'gzip'); assert.equal(s.headers.get('content-encoding'), null); assert.equal(await r.text(), await s.text());
  assert.equal((await fetch(`${a.base}/fonts/lexend.woff2`, { headers: { 'accept-encoding': 'gzip' } })).headers.get('content-encoding'), null);
  a.close();
});
