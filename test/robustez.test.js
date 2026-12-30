// Muita gente ao mesmo tempo e entradas que ninguém digitaria de propósito.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, subir } from './_apoio.mjs';

test('120 famílias ao mesmo tempo recebem o orçamento e confirmam', async () => {
  const a = await subir({ leitor: null, env: { TRUST_PROXY: '1' } }); const ana = await a.loja();
  a.db.addPayment(ana.id, { id: 'x', amount: 1, brCode: '', qrImage: '', expiresAt: Date.now() + 1e6 }); a.db.markPaid('x', Date.now() + 1e9);
  await ana.post('/listas', { varias: '# A | 1º ano\n2 cadernos universitários\n1 tesoura' }); const [l] = a.db.listas(ana.id);
  await ana.post('/precos', Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, '10'], [`comp:${i.codigo}`, '20']]))); await ana.post('/listas/na-hora', { na_hora: '1' });
  await Promise.all(Array.from({ length: 120 }, async (_, k) => {
    const de = { 'x-forwarded-for': `10.0.0.${k}` }; const p = (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id }, de)).headers.get('location');
    await a.visita.post(`${p}/pedir`, { familia: `Pessoa ${k}`, whatsapp: '11 95555-0101', qtd0: String(k + 1) }, de);
    const versao = (await a.visita.texto(p)).match(/name="versao" value="(\d+)"/)[1]; assert.equal((await a.visita.post(`${p}/confirmar`, { versao })).status, 303);
  }));
  const pedidos = a.db.pedidos(ana.id); assert.equal(pedidos.length, 120); assert.ok(pedidos.every((p) => p.etapa === 'separar' && p.itens[0].qtd === Number(p.familia.split(' ')[1]) + 1), 'ninguém recebe o pedido de outro');
  a.close();
});

test('entradas estranhas nunca derrubam o site nem viram código', async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# A | 1º ano\n1 tesoura' }); const lista = a.db.listas(ana.id)[0].id; const id = await a.pedir(ana.slug, '1 tesoura'); const rascunho = (await ana.post('/balcao/lista', { lista })).headers.get('location').split('/').at(-1);
  const maus = ['', '\0', '../../etc/passwd', "'; drop table lojas;--", '<script>alert(1)</script>', '__proto__', 'constructor', '-1', '1e309', '\u202e', '𝕏'.repeat(50), 'a'.repeat(7000), '👩‍👩‍👧‍👦'];
  const campos = ['nome', 'whatsapp', 'endereco', 'horario', 'escola', 'turma', 'itens', 'varias', 'colado', 'texto', 'extra', 'familia', 'versao', 'opcao0', 'qtd0', 'eco0', 'nome0', 'eco:tesoura', 'falta:tesoura', 'lista', 'acao', 'cor'];
  const abrir = ['/l/X', '/l/X/t/X', '/l/X/logo', '/p/X', '/p/X/status', '/p/X/arquivo/0', '/painel/p/X', '/listas/X', '/redefinir/X', '/balcao/X', '/painel/p/X/fechar', '/painel/p/X/papel', '/painel/p/X/ajustar', '/painel/novidades?desde=X', '/listas?escola=X', `/l/${ana.slug}/t/X`];
  const enviar = [`/l/${ana.slug}`, `/l/${ana.slug}/lista`, `/p/${id}/pedir`, `/p/${id}/confirmar`, `/painel/p/${id}/enviar`, `/painel/p/${id}/separar`, `/painel/p/${id}/guardar`, `/painel/p/${id}/fechar`, `/painel/p/${id}/renovar`, `/painel/p/${id}/ajustar`, `/painel/p/${id}/cancelar`, `/painel/p/${id}/voltar`, `/p/${id}/cancelar`, `/painel/p/${id}/avisei`, `/p/${id}/renovar`, '/balcao', '/balcao/lista', `/balcao/${rascunho}`, '/listas', '/listas/precos', `/listas/${lista}`, `/listas/${lista}/copiar`, '/precos', '/precos/colar', '/loja'];
  const conferir = async (rota, r, m) => { const t = await r.text(); assert.ok(r.status < 500, `${rota} deu ${r.status} com ${JSON.stringify(m).slice(0, 40)}`); assert.ok(!t.includes('<script>alert(1)'), `HTML solto em ${rota}`); };
  await Promise.all(maus.map(async (m) => {
    for (const r of abrir) await conferir(r, await ana.get(r.replaceAll('X', encodeURIComponent(m))), m);
    for (const r of enviar) await conferir(r, await ana.post(r, Object.fromEntries(campos.map((c) => [c, m]))), m);
  }));
  const loja = (await a.visita.post('/admin/nova', { nome: 'Nossa', whatsapp: '11955550100' }, ADMIN)).headers.get('location'); const daqui = [loja, `/admin/${ana.id}`];
  await Promise.all(maus.map(async (m) => {
    const c = encodeURIComponent(m); await conferir('admin', await a.visita.get(`/admin/${c}`, ADMIN), m); await conferir('trazidas', await a.visita.get(`${loja}?trazidas=${c}`, ADMIN), m);
    for (const r of ['/admin/nova', '/admin/listas', '/admin/listas/tirar', ...daqui.flatMap((d) => ['listas', 'montar', 'plano'].map((x) => `${d}/${x}`))]) await conferir(r, await a.visita.post(r, Object.fromEntries([...campos, 'para', 'email'].map((k) => [k, m])), ADMIN), m);
  }));
  assert.equal(a.db.loja(loja.split('/').at(-1)).pago_ate, null);
  for (const r of ['/%', '/%E0%A4%A', '/l/%ff', '//exemplo.com']) await conferir(r, await a.visita.get(r), r);
  assert.ok(a.db.loja(ana.id)); a.close();
});
