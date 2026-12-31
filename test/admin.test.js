// A administração: montar lojas, reaproveitar listas e entregar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, temEmail } from '../src/db.js';
import { ADMIN, subir } from './_apoio.mjs';

const LISTAS = '# Colégio A | 5º ano\n2 cadernos universitários\n1 tesoura\n# Colégio A | 1º ano\n1 estojo\n# Escola B | 1º ano\n3 borrachas';
const montar = async (opcoes) => {
  const a = await subir({ leitor: null, ...opcoes });
  const adm = { get: (p) => a.visita.get(p, ADMIN), texto: (p) => a.visita.texto(p, ADMIN), post: (p, b = {}) => a.visita.post(p, b, ADMIN) };
  const nova = async (nome = 'Papel & Cia', mais = {}) => (await adm.post('/admin/nova', { nome, whatsapp: '11955550100', ...mais })).headers.get('location').split('/').at(-1);
  const entrar = async (id, para) => { const r = await adm.post(`/admin/${id}/montar`, para ? { para } : {}); const h = { cookie: r.headers.get('set-cookie').split(';')[0] }; return { para: r.headers.get('location'), get: (p) => a.visita.get(p, h), texto: (p) => a.visita.texto(p, h), post: (p, b) => a.visita.post(p, b, h) }; };
  const linkDeSenha = async (id) => (await (await adm.post(`/admin/${id}/redefinir`)).text()).match(/\/redefinir\/[\w-]+/)[0];
  return { a, adm, nova, entrar, linkDeSenha };
};

test('toda a administração exige a senha', async () => {
  const { a, nova } = await montar(); const id = await nova();
  for (const p of ['/admin', '/admin/copia', '/admin/listas', `/admin/${id}`]) assert.equal((await a.visita.get(p)).status, 401, p);
  for (const p of ['/admin/nova', '/admin/listas', '/admin/listas/tirar', ...['listas', 'montar', 'apagar', 'plano', 'redefinir'].map((x) => `/admin/${id}/${x}`)]) assert.equal((await a.visita.post(p, { acao: 'liberar', varias: LISTAS })).status, 401, p);
  assert.ok(a.db.loja(id)); assert.equal(a.db.loja(id).pago_ate, null); assert.equal(a.db.acervo().length, 0); a.close();
});

test('montagem sem e-mail: a papelaria escreve o dela ao criar a senha', async () => {
  const { a, adm, nova, entrar, linkDeSenha } = await montar(); await a.loja('ana@loja.com');
  assert.equal((await adm.post('/admin/nova', { nome: 'X Y', whatsapp: '11955550100', email: 'torto' })).status, 400);
  const id = await nova(); await nova('Outra sem e-mail'); assert.equal(temEmail(a.db.loja(id)), false);
  for (const p of ['/admin', `/admin/${id}`]) assert.doesNotMatch(await adm.texto(p), /pendente:/, p);
  const dentro = await entrar(id); assert.doesNotMatch(await dentro.texto('/loja'), /pendente:|apagar a conta/i);

  const link = await linkDeSenha(id); assert.match(await a.visita.texto(link), /Papel &amp; Cia está pronta|Papel &#38; Cia está pronta/);
  const senha = 'senha só da loja';
  assert.equal((await a.visita.post(link, { senha })).status, 400, 'sem e-mail não entra'); assert.equal((await a.visita.post(link, { senha, email: 'torto' })).status, 400);
  const dela = await a.visita.post(link, { senha, email: 'ANA@loja.com' }); assert.equal(dela.status, 400); assert.match(await dela.text(), /Já existe uma conta/);
  assert.equal(a.db.loja(id).montagem, 1, 'nada muda enquanto há erro'); assert.equal((await dentro.get('/listas')).status, 200);
  assert.equal((await a.visita.post(link, { senha, email: 'dona@loja.com' })).status, 303); assert.equal((await dentro.get('/listas')).status, 303, 'o acesso de quem montou acaba');
  assert.equal((await a.visita.post('/entrar', { email: 'dona@loja.com', senha })).headers.get('location'), '/painel');

  // Numa conta que já é da papelaria, o link de senha não troca o e-mail.
  await a.visita.post(await linkDeSenha(id), { senha: 'outra senha boa', email: 'ladrao@x.com' }); assert.equal(a.db.loja(id).email, 'dona@loja.com'); a.close();
});

test('as listas de uma montagem servem para a próxima, sem preço e sem passar por cima', async () => {
  const { a, adm, nova, entrar, linkDeSenha } = await montar(); const um = await nova('Loja Um'); const loja1 = await entrar(um);
  await loja1.post('/listas', { varias: LISTAS }); const [l] = a.db.listas(um); assert.equal(l.turma, '1º ano');
  await loja1.post(`/listas/${l.id}`, { eco0: '12,34', comp0: '56,78', extra: '1 cola' });
  assert.deepEqual(a.db.acervo().map((x) => [x.escola, x.turma, x.itens.length]), [['Colégio A', '1º ano', 2], ['Colégio A', '5º ano', 2], ['Escola B', '1º ano', 1]]);
  assert.doesNotMatch(JSON.stringify(a.db.acervo()), /1234|5678|"eco"|"comp"/, 'o preço de uma loja nunca chega a outra');

  const dois = await nova('Loja Dois'); await (await entrar(dois)).post('/listas', { escola: 'colegio a', turma: '1º ANO', itens: '9 réguas' });
  await adm.post('/admin/listas', { varias: '# Colégio A | 1º ano\n1 estojo\n1 cola' });
  const r = await adm.post(`/admin/${dois}/listas`, { escola: 'Colégio A' }); assert.match(r.headers.get('location'), /trazidas=1$/); assert.match(await adm.texto(r.headers.get('location')), /1 lista entrou na loja/);
  assert.deepEqual(a.db.listas(dois).map((x) => [x.turma, x.itens[0].qtd]), [['1º ANO', 9], ['5º ano', 2]], 'a turma que já existia fica como estava');
  const t = await adm.texto(`/admin/${dois}`); assert.match(t, /value="Escola B"/); assert.doesNotMatch(t, /value="Colégio A"/);
  assert.equal(Object.values(a.db.precos(dois)).some((p) => p.eco !== null), false);

  // Depois da entrega, o que a papelaria faz é dela.
  await a.visita.post(await linkDeSenha(um), { senha: 'senha só da loja', email: 'um@x.com' }); const e = await a.visita.post('/entrar', { email: 'um@x.com', senha: 'senha só da loja' }); const antes = a.db.acervo().length;
  await a.visita.post('/listas', { escola: 'Só dela', turma: '1º', itens: '1 cola' }, { cookie: e.headers.get('set-cookie').split(';')[0] }); assert.equal(a.db.listas(um).length, 4); assert.equal(a.db.acervo().length, antes);
  assert.equal((await adm.post(`/admin/${um}/listas`, { escola: 'Escola B' })).status, 403); assert.equal((await adm.post(`/admin/${um}/apagar`)).status, 403);

  await adm.post('/admin/listas/tirar', { escola: 'Colégio A' }); assert.deepEqual([...new Set(a.db.acervo().map((x) => x.escola))], ['Escola B']); assert.equal(a.db.listas(dois).length, 2, 'as lojas não mudam');
  const ruim = await adm.post('/admin/listas', { varias: '# Sem turma\n1 cola\n# C | 1º\n1 cola' }); assert.equal(ruim.status, 400); assert.match(await ruim.text(), /1 lista foi salva/); a.close();
});

test('etapas da montagem, e cada botão abre a loja na tela certa', async () => {
  const { a, adm, nova, entrar } = await montar(); const id = await nova(); const linha = async () => (await adm.texto('/admin')).match(/<span>(Agora: [^<]+|Pronta para entregar)</)[1];
  assert.equal(await linha(), 'Agora: cadastrar as listas'); const e = await entrar(id); assert.equal(e.para, '/listas');
  await e.post('/listas', { varias: '# A | 1º\n1 tesoura\n1 estojo' }); assert.equal(await linha(), 'Agora: 2 itens sem preço');
  assert.match(await adm.texto(`/admin/${id}`), /name="para" value="\/listas\/precos"/); assert.match(await adm.texto(`/admin/${id}`), /wa\.me\/5511955550100\?text=/);
  await e.post('/listas/precos', { 'eco:tesoura': '5', 'eco:estojo': '9' }); assert.equal(await linha(), 'Agora: ligar a resposta na hora');
  assert.equal((await entrar(id, '/listas#na-hora')).para, '/listas#na-hora'); await e.post('/listas/na-hora', { na_hora: '1' }); assert.equal(await linha(), 'Agora: pôr logotipo, cor e horário');
  a.db.mudarCor(id, 'verde'); assert.equal(await linha(), 'Agora: receber o pagamento'); a.db.liberarPlano(id, Date.now() + 1e9); assert.equal(await linha(), 'Pronta para entregar');
  assert.equal((await entrar(id, '/plano')).para, '/plano'); assert.equal((await entrar(id, 'https://mau.com')).para, '/listas', 'só telas da loja');
  assert.match(await e.texto('/listas'), new RegExp(`Você está montando <strong>.*href="/admin/${id}"`)); assert.equal((await e.post('/sair')).headers.get('location'), `/admin/${id}`);
  const ana = await a.loja(); assert.doesNotMatch(await ana.texto('/listas'), /Você está montando/); assert.equal((await ana.post('/sair')).headers.get('location'), '/');
  for (const p of ['/admin', `/admin/${id}`, `/admin/${ana.id}`, '/admin/listas']) assert.doesNotMatch(await adm.texto(p), />[^<]*\b(false|null|undefined|NaN)\b/, p);
  assert.equal((await adm.get('/admin/naoexiste')).status, 404); a.close();
});

test('plano liberado à mão: não vira receita, e pagamento de verdade não é desfeito', async () => {
  const { a, adm, nova } = await montar(); const id = await nova(); const pagoAte = () => a.db.loja(id).pago_ate;
  await adm.post(`/admin/${id}/plano`, { acao: 'liberar' }); assert.ok(pagoAte() > Date.now()); assert.equal(a.db.receita().total, 0);
  assert.equal((await adm.post(`/admin/${id}/apagar`)).status, 403, 'loja com plano não some por engano');
  await adm.post(`/admin/${id}/plano`, { acao: 'tirar' }); assert.equal(pagoAte(), null);
  a.db.addPayment(id, { id: 'p1', amount: 49000, brCode: '', qrImage: '', expiresAt: Date.now() + 1e6 }); a.db.markPaid('p1', Date.now() + 1e9);
  await adm.post(`/admin/${id}/plano`, { acao: 'tirar' }); assert.ok(pagoAte() > Date.now()); assert.doesNotMatch(await adm.texto(`/admin/${id}`), /Voltar para o teste|Liberar o plano/);
  const outra = await nova('Apagar esta'); assert.equal((await adm.post(`/admin/${outra}/apagar`)).status, 303); assert.equal(a.db.loja(outra), undefined);
  a.close(); const v = await montar({ env: { SEASON_END: '2020-01-01' } }); const w = await v.nova(); await v.adm.post(`/admin/${w}/plano`, { acao: 'liberar' }); assert.equal(v.a.db.loja(w).pago_ate, null); v.a.close();
});

test('banco antigo: as listas das lojas em montagem já entram no acervo, uma vez só', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'acervo-')), 'x.db'); let db = openDb(f); const l = (escola) => [{ escola, turma: '1º', itens: [{ linha: '1 cola', codigo: 'cola', nome: 'Cola', qtd: 1, coletivo: false }] }];
  const nossa = db.criarLoja({ nome: 'N', senha: 'x', whatsapp: '1', endereco: '', montagem: 1 }); const dela = db.criarLoja({ nome: 'D', email: 'd@x.com', senha: 'x', whatsapp: '1', endereco: '' });
  db.guardarListas(nossa, l('Nossa')); db.guardarListas(dela, l('Dela')); db.close();
  const cru = new DatabaseSync(f); cru.exec('drop table acervo'); cru.close();
  db = openDb(f); assert.deepEqual(db.acervo().map((x) => x.escola), ['Nossa']); db.tirarDoAcervo('nossa'); db.close(); db = openDb(f); assert.equal(db.acervo().length, 0, 'o que saiu não volta ao reiniciar'); db.close();
});
