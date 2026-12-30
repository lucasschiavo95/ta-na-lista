// Depois da confirmação: item que acabou, desistência e toque errado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { subir } from './_apoio.mjs';

const montar = async () => {
  const a = await subir({ leitor: null }); const ana = await a.loja(); await ana.post('/listas', { varias: '# Colégio A | 4º ano\n2 cadernos universitários\n1 tesoura\n1 mochila' }); await ana.post('/listas/na-hora', { na_hora: '1' }); const [l] = a.db.listas(ana.id);
  await ana.post('/precos', Object.fromEntries(l.itens.flatMap((i) => [[`eco:${i.codigo}`, '10'], [`comp:${i.codigo}`, '20']]))); a.db.liberarPlano(ana.id, Date.now() + 1e10);
  const confirmado = async () => { const id = (await a.visita.post(`/l/${ana.slug}/lista`, { lista: l.id })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia: 'Carla', whatsapp: '11 95555-0101' }); await a.visita.post(`/p/${id}/confirmar`, { versao: String(a.db.pedido(id).enviado_em) }); assert.equal(a.db.pedido(id).etapa, 'separar'); return id; };
  const ajustar = (id, campos = {}) => ana.post(`/painel/p/${id}/ajustar`, { qtd0: '2', qtd1: '1', qtd2: '1', opcao0: 'eco', opcao1: 'eco', opcao2: 'eco', ...campos });
  const separar = (id, ...xs) => ana.post(`/painel/p/${id}/separar`, { acao: 'pronto', ...Object.fromEntries(xs.map((x) => [`sep${x}`, '1'])) });
  const novos = async (desde) => (await (await ana.get(`/painel/novidades?desde=${desde}`)).json()).novos;
  return { a, ana, confirmado, ajustar, separar, novos };
};

test('acabou na hora de separar: tira, avisa a família e o pedido anda', async () => {
  const { a, ana, confirmado, ajustar, separar } = await montar(); const id = await confirmado();
  const r = await separar(id, 0, 1); assert.equal(r.status, 400); assert.match(await r.text(), /Falta marcar 1 item\. Se acabou na loja/);
  assert.equal((await ajustar(id)).status, 303); assert.equal(a.db.pedido(id).mudou_em, null, 'salvar sem mudar nada não vira mudança');
  await ajustar(id, { tirar2: '1' }); assert.match(await ana.texto('/painel'), /Avise a mudança/);
  const t = await ana.texto(`/painel/p/${id}`); assert.match(t, /O seu pedido mudou\. Saiu: Mochila[^.]*\. O total ficou em R\$ 30,00\./); assert.doesNotMatch(t, /name="sep2"/); assert.match(await a.visita.texto(`/p/${id}`), /Saiu do pedido: Mochila/);
  assert.deepEqual(await (await ana.post(`/painel/p/${id}/avisei`)).json(), { salvo: true }); assert.doesNotMatch(await ana.texto('/painel'), /Avise a mudança/);
  await separar(id, 0, 1); assert.equal(a.db.pedido(id).etapa, 'pronto'); assert.doesNotMatch(await ana.texto(`/painel/p/${id}`), /pedido mudou/, 'a mudança já foi avisada');
  // Chegou outra mochila: volta para o pedido e para a separação.
  await ajustar(id); const p = a.db.pedido(id); assert.deepEqual([p.etapa, p.itens[2].falta, p.itens[2].separado], ['separar', false, false]); assert.deepEqual(p.itens.slice(0, 2).map((i) => i.separado), [true, true]); a.close();
});

test('quantidade, opção e item novo refazem o total; o que aumentou volta para separar', async () => {
  const { a, ana, confirmado, ajustar, separar } = await montar(); const id = await confirmado(); await separar(id, 0, 1, 2); assert.equal(a.db.pedido(id).etapa, 'pronto');
  await ajustar(id, { qtd0: '1' }); assert.equal(a.db.pedido(id).etapa, 'pronto', 'diminuir não exige pegar de novo'); assert.match(await ana.texto(`/painel/p/${id}`), /O seu pedido mudou\. O total ficou em R\$ 30,00\. O material está separado/);
  await ajustar(id, { qtd0: '3', opcao1: 'comp', extra: '2 tesouras' }); const p = a.db.pedido(id); assert.equal(p.etapa, 'separar'); assert.deepEqual(p.itens.map((i) => [i.qtd, i.opcao, Boolean(i.separado)]), [[3, 'eco', false], [1, 'comp', false], [1, 'eco', true], [2, 'eco', false]]); assert.match(await a.visita.texto(`/p/${id}`), /R\$\s80,00/);
  const antes = JSON.stringify(a.db.pedido(id)); for (const [campos, erro] of [[{ extra: '1 globo terrestre' }, /Falta o preço de/], [{ tirar0: '1', tirar1: '1', tirar2: '1', tirar3: '1', qtd3: '2' }, /cancele o pedido/]]) { const r = await ajustar(id, campos); assert.equal(r.status, 400); assert.match(await r.text(), erro); } assert.equal(JSON.stringify(a.db.pedido(id)), antes, 'com erro, nada muda'); a.close();
});

test('cancelar pela loja ou pela família, e desfazer', async () => {
  const { a, ana, confirmado, separar, novos } = await montar(); const id = await confirmado(); await ana.post(`/painel/p/${id}/separar`, { acao: 'salvar', sep0: '1' });
  const desde = Date.now() - 1; await a.visita.post(`/p/${id}/cancelar`); assert.deepEqual((await novos(desde)).filter((x) => /cancelou/.test(x.titulo)).map((x) => [x.titulo, x.texto]), [['Carla cancelou o pedido', 'Já havia itens separados. Devolva à prateleira.']]);
  assert.match(await a.visita.texto(`/p/${id}`), /Você cancelou este pedido/); let t = await ana.texto(`/painel/p/${id}`); assert.match(t, /Carla cancelou pela página/); assert.match(t, /Devolver à prateleira/);
  t = await ana.texto('/painel'); assert.match(t, /id="cancelados"/); assert.match(t, /Viraram pedido<\/dt><dd>0/, 'cancelado não conta como venda');
  await ana.post(`/painel/p/${id}/voltar`); assert.equal(a.db.pedido(id).etapa, 'separar'); assert.equal(a.db.pedido(id).itens[0].separado, true, 'o que estava separado continua');
  await separar(id, 0, 1, 2); await ana.post(`/painel/p/${id}/voltar`); assert.equal(a.db.pedido(id).etapa, 'separar'); await separar(id, 0, 1, 2); await ana.post(`/painel/p/${id}/entregar`); assert.equal((await a.visita.post(`/p/${id}/cancelar`)).status, 303); assert.equal(a.db.pedido(id).etapa, 'entregue', 'entregue não se cancela pela página'); await ana.post(`/painel/p/${id}/voltar`); assert.equal(a.db.pedido(id).etapa, 'pronto');
  await ana.post(`/painel/p/${id}/cancelar`); assert.match(await a.visita.texto(`/p/${id}`), /cancelou este pedido\. Se foi engano/); await a.visita.post(`/p/${id}/apagar`); assert.equal(a.db.pedido(id), undefined, 'depois de cancelado, a família apaga os dados');
  const outro = await confirmado(); const beto = await a.loja('beto@x.com', 'Beto'); for (const r of ['ajustar', 'cancelar', 'voltar']) { assert.equal((await beto.post(`/painel/p/${outro}/${r}`)).status, 404); assert.equal((await a.visita.post(`/painel/p/${outro}/${r}`)).headers.get('location'), '/entrar'); } assert.equal((await beto.get(`/painel/p/${outro}/ajustar`)).status, 404); assert.equal(a.db.pedido(outro).etapa, 'separar'); a.close();
});
