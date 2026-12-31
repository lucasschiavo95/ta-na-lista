// O auge da temporada: muitas escolas, muitos pedidos e mais de uma pessoa da loja mexendo na mesma coisa.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { subir } from './_apoio.mjs';

let b; before(async () => { b = await chromium.launch(process.env.CHROMIUM_SANDBOX === '0' ? { args: ['--no-sandbox'] } : {}); }); after(() => b.close());
const abrir = async (a, dona, largura = 390) => {
  const c = await b.newContext({ viewport: { width: largura, height: 844 }, bypassCSP: true, locale: 'pt-BR' }); const k = dona.cookie.indexOf('=');
  await c.addCookies([{ name: dona.cookie.slice(0, k), value: dona.cookie.slice(k + 1), url: a.base }]); const p = await c.newPage(); p.setDefaultTimeout(5000); return p;
};
const ITENS = '1 estojo\n1 tesoura\n2 colas\n1 mochila';
const PRECOS = [['estojo', 'Estojo'], ['tesoura', 'Tesoura sem ponta'], ['mochila', 'Mochila']];
async function loja(a, escolas = 1) {
  const ana = await a.loja(); await ana.post('/listas', { varias: Array.from({ length: escolas }, (_, i) => `# Escola ${String.fromCharCode(65 + i)} | 1º ano\n${ITENS}`).join('\n') });
  a.db.guardarPrecos(ana.id, a.db.listas(ana.id)[0].itens.map((i, x) => [i.codigo, { nome: i.nome, eco: 500 + x, comp: 900 + x }])); a.db.liberarPlano(ana.id, Date.now() + 9e8); await ana.post('/listas/na-hora', { na_hora: '1' });
  const lista = a.db.listas(ana.id)[0].id;
  const confirmado = async (familia = 'Carla') => {
    const id = (await a.visita.post(`/l/${ana.slug}/lista`, { lista })).headers.get('location').slice(3); await a.visita.post(`/p/${id}/pedir`, { familia, whatsapp: '11 95555-0101' });
    await a.visita.post(`/p/${id}/confirmar`, { versao: a.db.pedido(id).enviado_em }); assert.equal(a.db.pedido(id).etapa, 'separar'); return id;
  };
  return { ana, confirmado };
}
const feitos = (a, id) => a.db.pedido(id).itens.map((i) => (i.separado ? 1 : 0)).join('');

test('duas pessoas separam o mesmo pedido, e ninguém apaga a marca de ninguém', async () => {
  const a = await subir({ payments: null, leitor: null }); const { ana, confirmado } = await loja(a); const id = await confirmado(); const u = `/painel/p/${id}`;
  const [p, q] = [await abrir(a, ana), await abrir(a, ana)]; await p.goto(a.base + u); await q.goto(a.base + u); const caixa = (tela, x) => tela.locator('.item input').nth(x);
  await caixa(p, 0).check(); await p.getByText('Salvo.').waitFor(); await caixa(q, 1).check(); await q.getByText('Salvo.').waitFor(); assert.equal(feitos(a, id), '1100');
  assert.equal(await caixa(q, 0).isChecked(), true, 'a segunda tela mostra o que a primeira separou'); assert.match(await q.locator('.topo').innerText(), /2 de 4/);
  const olhar = (tela) => tela.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await olhar(p); await p.getByText('2 de 4').waitFor(); await caixa(p, 1).uncheck(); await p.waitForTimeout(300); assert.equal(feitos(a, id), '1000', 'desmarcar também vale');
  // A segunda ainda não olhou. Conclui o que falta sem ver a mudança da primeira: o site avisa, em vez de fechar errado.
  await caixa(q, 2).check(); await caixa(q, 3).check(); await q.waitForTimeout(400); assert.equal(await caixa(q, 1).isChecked(), false); assert.equal(feitos(a, id), '1011'); await caixa(q, 1).check(); await q.waitForTimeout(300);
  await q.locator('button', { hasText: 'Está tudo separado' }).click(); await q.getByText('Pronto para retirar').waitFor(); await olhar(p); await p.getByText('Pronto para retirar').waitFor(); a.close();
});

test('separar sem script: a folha antiga não desfaz a marca nova, e quem não manda o começo continua valendo', async () => {
  const a = await subir({ payments: null, leitor: null }); const { ana, confirmado } = await loja(a); const id = await confirmado(); const mandar = (c) => ana.post(`/painel/p/${id}/separar`, { acao: 'salvar', ...c });
  assert.match(await ana.texto(`/painel/p/${id}`), /name="antes" value=""/); await mandar({ antes: '', sep0: '1' }); await mandar({ antes: '', sep1: '1' }); assert.equal(feitos(a, id), '1100');
  assert.match(await ana.texto(`/painel/p/${id}`), /name="antes" value="0,1"/); await mandar({ antes: '0,1', sep1: '1' }); assert.equal(feitos(a, id), '0100');
  const r = await ana.post(`/painel/p/${id}/separar`, { antes: '1', sep1: '1', sep0: '1', acao: 'pronto' }); assert.equal(r.status, 400); assert.match(await r.text(), /Falta marcar 2 itens/); await mandar({ sep3: '1' }); assert.equal(feitos(a, id), '0001'); a.close();
});

test('preços: a tela aberta há mais tempo não desfaz o preço que outra pessoa acabou de mudar', async () => {
  const a = await subir({ payments: null, leitor: null }); const ana = await a.loja(); a.db.guardarPrecos(ana.id, PRECOS.map(([c, nome]) => [c, { nome, eco: 1000, comp: 2000 }]));
  const [p, q] = [await abrir(a, ana, 1280), await abrir(a, ana, 1280)]; const salvar = (t) => t.locator('form[action="/precos"] button', { hasText: 'Salvar' }).first().click();
  for (const t of [p, q]) { await t.goto(`${a.base}/precos`); for (const d of await t.locator('details.antigos:not([open]) > summary').all()) await d.click(); }
  await p.fill('[name="eco:estojo"]', '12,50'); await salvar(p); await p.getByText('Preços salvos').waitFor(); await q.fill('[name="eco:mochila"]', '99,90'); await salvar(q); await q.getByText('Preços salvos').waitFor();
  const v = a.db.precos(ana.id); assert.deepEqual([v.estojo.eco, v.mochila.eco, v.tesoura.eco, v.mochila.comp], [1250, 9990, 1000, 2000]); a.close();
});

test('muitas escolas e muitos pedidos: a busca se lê, a fila não vira um rolo e a soma cabe na folha', async () => {
  const a = await subir({ payments: null, leitor: null }); const { ana, confirmado } = await loja(a, 9); const ids = []; for (let k = 0; k < 20; k++) ids.push(await confirmado(`Família ${String.fromCharCode(65 + k)}`));
  a.db.mudar(ids[0], ['separar'], (p) => { p.itens[0].qtd = 1250; }); const p = await abrir(a, ana);
  for (const w of [320, 390, 1280]) for (const u of [`/l/${ana.slug}`, '/balcao', '/listas', '/painel', '/painel/itens']) {
    await p.setViewportSize({ width: w, height: 844 }); await p.goto(a.base + u); await p.evaluate(axe.source);
    const ruim = await p.evaluate(() => globalThis.axe.run({ resultTypes: ['violations'] }).then((r) => r.violations.map((v) => `${v.id} ${v.nodes[0].html.slice(0, 90)}`))); assert.deepEqual(ruim, [], `${u} em ${w}`);
    const [largura, cortado, rotulo] = await p.evaluate(() => {
      const r = document.querySelector('.topo + form > [data-busca] > label'); const dentro = r && r.getBoundingClientRect().bottom <= document.querySelector('.topo').getBoundingClientRect().bottom;
      return [document.documentElement.scrollWidth, [...document.querySelectorAll('.q')].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().left < Math.max(0, e.closest('.pauta').getBoundingClientRect().left); }).length, r && [getComputedStyle(r).color, dentro]];
    });
    assert.ok(largura <= w, `${u} passa da tela em ${w}`); assert.equal(cortado, 0, `quantidade cortada em ${u}, ${w}`); if (rotulo) assert.deepEqual(rotulo, ['rgb(255, 255, 255)', true], `${u} em ${w}: rótulo claro só vale dentro da faixa`);
  }
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${a.base}/painel`); const vistas = () => p.locator('.fichas a:visible').count(); assert.equal(await vistas(), 12); await p.getByText('Ver mais 8').waitFor();
  await p.fill('#busca', 'família t'); assert.equal(await vistas(), 1); await p.fill('#busca', ''); assert.equal(await vistas(), 12, 'limpar a busca recolhe de novo'); a.close();
});
