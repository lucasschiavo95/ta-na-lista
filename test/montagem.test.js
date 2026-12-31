import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codigoPara, lerListas, lerTabela, lerTexto } from '../src/logica.js';
import { ADMIN, PNG, subir } from './_apoio.mjs';

const foto = (escola, turma, bytes = PNG) => { const f = new FormData(); f.set('escola', escola); f.set('turma', turma); if (bytes) f.append('fotos', new Blob([bytes]), 'x'); return f; };

test('lista por foto: lê em segundo plano, guarda a foto para conferir e não vira página de família', async () => {
  let soltar; const espera = new Promise((ok) => { soltar = ok; });
  const a = await subir({ leitor: async () => { await espera; return { itens: lerTexto('2 cadernos\n1 tesoura'), uso: { entrada: 10, saida: 5 } }; } });
  const ana = await a.loja(); const beto = await a.loja('beto@x.com', 'Beto');
  const r = await ana.post('/listas/foto', foto('Colégio | # A', '4º ano')); assert.equal(r.headers.get('location'), '/listas?escola=Col%C3%A9gio%20A');
  const [l] = a.db.leiturasDeLista(ana.id); assert.equal(l.etapa, 'lendo');
  assert.match(await ana.texto('/listas'), /Fotos em leitura.*Lendo/s); assert.equal((await a.visita.get(`/p/${l.id}`)).status, 404);
  const antes = await (await ana.get('/listas/novidades')).json(); soltar(); await a.fila.vazia();
  assert.notEqual((await (await ana.get('/listas/novidades')).json()).atual, antes.atual);
  const [lista] = a.db.listas(ana.id); assert.deepEqual([lista.escola, lista.turma, lista.itens.length], ['Colégio A', '4º ano', 2]);
  assert.match(await ana.texto(`/listas/${lista.id}`), new RegExp(`Lista original.*/p/${l.id}/arquivo/0`, 's'));
  assert.equal((await a.visita.get(`/p/${l.id}`)).status, 404); assert.equal((await beto.get(`/listas/${lista.id}`)).status, 404);
  assert.equal(a.db.pedidos(ana.id).length, 0, 'não aparece nos pedidos'); assert.equal(a.db.loja(ana.id).leituras, 1);
  assert.equal((await a.visita.post('/listas/foto', foto('A', 'B'))).headers.get('location'), '/entrar');
  assert.match(await (await ana.post('/listas/foto', foto('A', ''))).text(), /Escreva a escola e a turma/);
  assert.match(await (await ana.post('/listas/foto', foto('A', 'B', null))).text(), /Escolha uma foto/);
  assert.match(await (await ana.post('/listas/foto', foto('A', 'B', Buffer.from('oi')))).text(), /Use fotos/); assert.equal(a.db.loja(ana.id).leituras, 1);
  a.db.purge(Date.now() + 3 * 86_400_000); assert.equal(a.db.listas(ana.id).length, 1, 'a foto vence, a lista fica'); assert.doesNotMatch(await ana.texto(`/listas/${lista.id}`), /Lista original/);
  a.close();
});

test('lista por foto: falha pode ser repetida ou descartada', async () => {
  let itens = []; const a = await subir({ leitor: async () => ({ itens, uso: { entrada: 0, saida: 0 } }) }); const ana = await a.loja();
  await ana.post('/listas/foto', foto('A', '1º ano')); await a.fila.vazia();
  const [l] = a.db.leiturasDeLista(ana.id); assert.equal(l.etapa, 'erro'); assert.match(await ana.texto('/listas'), /Tentar de novo/);
  itens = lerTexto('1 cola'); assert.equal((await ana.post(`/p/${l.id}/reler`)).headers.get('location'), '/listas'); await a.fila.vazia(); assert.equal(a.db.listas(ana.id).length, 1);
  itens = []; await ana.post('/listas/foto', foto('A', '2º ano')); await a.fila.vazia();
  assert.equal((await ana.post(`/p/${a.db.leiturasDeLista(ana.id)[0].id}/apagar`)).headers.get('location'), '/listas'); assert.equal(a.db.leiturasDeLista(ana.id).length, 0);
  a.close();
});

test('preços que faltam: uma vez cada, por importância, e a resposta do WhatsApp volta para o item certo', async () => {
  const a = await subir(); const ana = await a.loja();
  await ana.post('/listas', { varias: '# A | 1\n1 estojo\n1 globo terrestre\n# A | 2\n2 globos terrestres\n1 tesoura\n1 caderno de caligrafia 40 folhas\n# A | 3\n1 globo terrestre\n1 fichário azul' });
  await ana.post('/precos', { 'eco:tesoura': '5', 'comp:tesoura': '' });
  const t = await ana.texto('/listas/precos'); assert.match(t, /3 listas/); assert.doesNotMatch(t, /name="eco:tesoura"/);
  const codigos = [...t.matchAll(/name="eco:([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(codigos).size, codigos.length); assert.match(codigos[0], /globo/);
  assert.equal((await ana.post('/listas/precos', { [`eco:${codigos[0]}`]: '59,90', 'eco:intruso': '1' })).headers.get('location'), '/listas/precos?salvo');
  assert.equal(a.db.precos(ana.id)[codigos[0]].eco, 5990); assert.equal(a.db.precos(ana.id).intruso, undefined);
  const mensagem = (await ana.texto('/listas/precos')).match(/<textarea id="copia"[^>]*>([^<]+)/)[1];
  const resposta = mensagem.split('\n').map((l, i) => (i ? `${l} ${i}0 / ${i}5,50` : l)).join('\n');
  assert.equal((await ana.post('/precos/colar', { colado: resposta })).status, 303);
  assert.match(await ana.texto('/listas/precos'), /Todas as listas têm todos os preços/); assert.match(await ana.texto('/listas'), /3 com todos os preços/);
  a.close();
});

test('todo item de lista tem um nome que leva de volta ao mesmo preço', () => {
  const itens = lerListas('# A | 1\n2 cadernos universitários 200 folhas\n1 caderno 10 matérias\n1 caixa de lápis de cor 36 cores\n1 cola branca 90 g\n1 pincel nº 12\n1 livro: O Menino\n1 pacote de sulfite A4 500 folhas\n3 cartolinas brancas\n1 dicionário inglês').listas[0].itens;
  for (const i of itens) { const [l] = lerTabela(`${i.nome}: 10 / 20`).linhas; assert.ok(l, i.nome); assert.equal(codigoPara(l.nome), i.codigo, i.nome); assert.deepEqual([l.eco, l.comp], [1000, 2000]); }
});

test('tabela aceita o jeito de responder no WhatsApp', () => {
  const um = (s) => { const [l] = lerTabela(s).linhas; return l && [l.nome, l.eco, l.comp]; };
  assert.deepEqual(um('Estojo: 15'), ['Estojo', 1500, null]); assert.deepEqual(um('Estojo: R$ 14,90 e R$ 49,90'), ['Estojo', 1490, 4990]); assert.deepEqual(um('Caderno 96 folhas: 12 - 27,9'), ['Caderno 96 folhas', 1200, 2790]);
  assert.deepEqual(um('Estojo 14,90'), ['Estojo', 1490, null]); assert.deepEqual(um('Estojo; 14,90; 49,90'), ['Estojo', 1490, 4990]); assert.equal(um('Estojo:'), undefined);
});

test('cópia dos dados: só para a administração, e abre inteira', async () => {
  const a = await subir(); const ana = await a.loja(); await ana.post('/listas', { escola: 'A', turma: '1', itens: '1 cola' });
  assert.equal((await ana.get('/admin/copia')).status, 401);
  const r = await a.visita.get('/admin/copia', ADMIN); assert.match(r.headers.get('content-disposition'), /ta-na-lista-\d{4}-\d\d-\d\d\.db/); assert.match(r.headers.get('cache-control') ?? '', /no-store/);
  const f = join(mkdtempSync(join(tmpdir(), 'tnl-')), 'c.db'); writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  const db = new DatabaseSync(f); assert.equal(db.prepare('select count(*) n from listas').get().n, 1); db.close(); a.close();
});

test('prévia do link no WhatsApp, só com endereço definido e nunca em pedido de família', async () => {
  const a = await subir({ env: { PUBLIC_URL: 'https://loja.exemplo' } }); const ana = await a.loja('ana@loja.com', 'Papel "A" & Cia');
  const t = await a.visita.texto(`/l/${ana.slug}`); assert.match(t, /og:title" content="Lista de material na Papel &#34;A&#34; &#38; Cia"|og:title" content="Lista de material na Papel &quot;A&quot; &amp; Cia"/); assert.match(t, /https:\/\/loja\.exemplo\/cartao-azul\.png/);
  const { id } = await a.mandar(ana.slug, '1 cola'); assert.doesNotMatch(await a.visita.texto(`/p/${id}`), /og:/);
  const r = await a.visita.get('/cartao.png'); assert.equal(r.headers.get('content-type'), 'image/png'); assert.ok((await r.arrayBuffer()).byteLength < 300_000);
  a.close(); const b = await subir(); assert.doesNotMatch(await b.visita.texto('/'), /og:/); b.close();
});

test('um formulário só: a lista digitada entra pela mesma tela da foto', async () => {
  const a = await subir({ leitor: async () => ({ itens: [], uso: { entrada: 0, saida: 0 } }) }); const ana = await a.loja();
  const f = foto('A', '1º ano', null); f.set('itens', '2 cadernos\n1 cola'); f.append('fotos', new Blob([]), '');
  const r = await ana.post('/listas/foto', f); assert.equal(a.db.listas(ana.id)[0].itens.length, 2); assert.equal(r.headers.get('location'), `/listas/${a.db.listas(ana.id)[0].id}`); assert.equal(a.db.loja(ana.id).leituras, 0);
  const g = foto('B', '1º ano'); g.set('itens', '1 cola'); const t = await (await ana.post('/listas/foto', g)).text(); assert.match(t, /Os dois juntos, não/); assert.match(t, />1 cola</, 'o que foi digitado não se perde'); assert.equal(a.db.listas(ana.id).length, 1);
  a.close();
});

test('turmas na ordem da escola, do maternal ao médio', async () => {
  const a = await subir(); const ana = await a.loja();
  await ana.post('/listas', { varias: ['1ª série do Médio', '10º ano', '9º ano', '1º ano', 'Maternal II', 'Pré II', 'Infantil 4', 'Berçário'].map((t) => `# A | ${t}\n1 cola`).join('\n') });
  assert.deepEqual(a.db.listas(ana.id).map((l) => l.turma), ['Berçário', 'Maternal II', 'Infantil 4', 'Pré II', '1º ano', '9º ano', '10º ano', '1ª série do Médio']); a.close();
});

test('orçar: o que falta preço vem primeiro, sem trocar o preço de item', async () => {
  const a = await subir(); const ana = await a.loja();
  await ana.post('/precos', { 'eco:tesoura': '5', 'comp:tesoura': '' });
  const id = await a.pedir(ana.slug, '1 tesoura\n1 globo terrestre\n1 tesoura sem ponta infantil azul\n1 ábaco');
  const t = await ana.texto(`/painel/p/${id}`); const nomes = [...t.matchAll(/data-item><span class="q">1 ×<\/span><span><strong>([^<]+)/g)].map((m) => m[1]);
  const campos = [...t.matchAll(/name="eco(\d+)"/g)].map((m) => Number(m[1])); const { itens } = a.db.pedido(id);
  assert.deepEqual(nomes, campos.map((x) => itens[x].nome), 'cada campo pertence ao item ao lado'); assert.match(t, /\d+ (item|itens) sem preço/); assert.ok(itens[campos.at(-1)].codigo === 'tesoura');
  a.close();
});
