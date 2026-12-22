// Lê a foto ou o PDF da lista com o Claude. Nada aqui decide preço: só transcreve.
import Anthropic from '@anthropic-ai/sdk';
import { lerResposta, pedidoDeLeitura } from './logica.js';

const MAX_TOKENS_PDF = 40_000; // um PDF enorme custaria caro
const FORMATO = {
  type: 'json_schema',
  schema: {
    type: 'object', additionalProperties: false, required: ['itens'],
    properties: {
      itens: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['linha', 'nome', 'qtd', 'id'],
          properties: { linha: { type: 'string' }, nome: { type: 'string' }, qtd: { type: 'integer' }, id: { anyOf: [{ type: 'string' }, { type: 'null' }] } },
        },
      },
    },
  },
};

/** `mensagem` pode ser mostrada à família. */
export class LeituraErro extends Error {
  constructor(motivo, mensagem) { super(motivo); this.mensagem = mensagem; }
}

export function createLeitor({ apiKey, model, fetch }) {
  const client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 1, ...(fetch && { fetch }) });
  // O Haiku não aceita um segundo modelo para o caso de recusa.
  const comReserva = !model.includes('haiku');

  return async function ler(arquivos) {
    const messages = [{
      role: 'user',
      content: [
        ...arquivos.map(({ tipo, bytes }) => ({
          type: tipo === 'application/pdf' ? 'document' : 'image',
          source: { type: 'base64', media_type: tipo, data: Buffer.from(bytes).toString('base64') },
        })),
        { type: 'text', text: 'Transcreva os itens desta lista de material.' },
      ],
    }];
    const base = { model, system: pedidoDeLeitura(), messages };
    if (arquivos.some((a) => a.tipo === 'application/pdf')) {
      const { input_tokens: tamanho } = await client.messages.countTokens(base);
      if (tamanho > MAX_TOKENS_PDF) throw new LeituraErro('pdf grande', 'Esse PDF é grande demais. Mande só a página da lista.');
    }
    const pedido = { ...base, max_tokens: 16_000, output_config: { effort: 'low', format: FORMATO } };
    const uso = { entrada: 0, saida: 0 };
    for (let vez = 1; ; vez++) {
      const r = comReserva
        ? await client.beta.messages.create({ ...pedido, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
        : await client.messages.create(pedido);
      uso.entrada += r.usage.input_tokens + (r.usage.cache_read_input_tokens ?? 0) + (r.usage.cache_creation_input_tokens ?? 0);
      uso.saida += r.usage.output_tokens;
      if (r.stop_reason === 'end_turn') {
        const texto = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
        return { itens: lerResposta(JSON.parse(texto)), uso };
      }
      // A API pode devolver uma resposta fora do formato; repetir uma vez costuma resolver.
      if (r.stop_reason !== 'schema_enforcement_failed' || vez === 2) throw new LeituraErro(`parou em ${r.stop_reason}`);
    }
  };
}
