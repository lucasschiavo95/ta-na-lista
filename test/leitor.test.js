import test from 'node:test';
import assert from 'node:assert/strict';
import { LeituraErro, createLeitor } from '../src/leitor.js';

const FOTO = { tipo: 'image/jpeg', bytes: Buffer.from('foto') };
const resposta = (texto, extra = {}) => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'm', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: texto }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 5000, output_tokens: 800 }, ...extra });
const BOA = JSON.stringify({ itens: [{ linha: '2 cad. univ.', nome: 'caderno', qtd: 2, id: 'caderno-1' }] });
function falso(respostas, model = 'claude-opus-5-6') {
  const pedidos = [];
  const fetch = async (url, init) => { const corpo = JSON.parse(init.body); pedidos.push({ url: String(url), corpo, headers: new Headers(init.headers) }); return new Response(JSON.stringify(respostas.shift()), { headers: { 'content-type': 'application/json' } }); };
  return { pedidos, ler: createLeitor({ apiKey: 'chave-de-teste', model, fetch }) };
}

test('manda a foto no formato certo e soma o uso', async () => {
  const { ler, pedidos } = falso([resposta(BOA)]);
  const { itens, uso } = await ler([FOTO]);
  assert.deepEqual([itens[0].codigo, itens[0].qtd], ['caderno-1', 2]);
  assert.deepEqual(uso, { entrada: 5000, saida: 800 });
  const [{ corpo, headers }] = pedidos;
  assert.deepEqual(corpo.messages[0].content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from('foto').toString('base64') } });
  assert.equal(corpo.output_config.format.type, 'json_schema'); assert.equal(corpo.fallbacks, 'default');
  assert.match(headers.get('anthropic-beta'), /server-side-fallback/);
});
test('Haiku não recebe a opção que ele recusa', async () => {
  const { ler, pedidos } = falso([resposta(BOA)], 'claude-haiku-5-5');
  await ler([FOTO]); assert.equal(pedidos[0].corpo.fallbacks, undefined); assert.equal(pedidos[0].headers.get('anthropic-beta'), null);
});
test('formato quebrado tenta uma vez; recusa e corte viram erro', async () => {
  const ruim = resposta('{', { stop_reason: 'schema_enforcement_failed' });
  const { ler, pedidos } = falso([ruim, resposta(BOA)]);
  assert.equal((await ler([FOTO])).uso.entrada, 10_000); assert.equal(pedidos.length, 2);
  for (const r of [[ruim, ruim], [resposta('', { stop_reason: 'refusal' })], [resposta('{"it', { stop_reason: 'max_tokens' })]]) await assert.rejects(falso(r).ler([FOTO]), LeituraErro);
});
test('PDF enorme é barrado antes de gastar', async () => {
  const pdf = { tipo: 'application/pdf', bytes: Buffer.from('%PDF-') };
  const { ler, pedidos } = falso([{ input_tokens: 90_000 }]);
  await assert.rejects(ler([pdf]), (e) => /grande demais/.test(e.mensagem)); assert.equal(pedidos.length, 1); assert.match(pedidos[0].url, /count_tokens/);
});
