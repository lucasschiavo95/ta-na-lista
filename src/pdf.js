// Lê o texto do PDF da escola no próprio aparelho. O arquivo não sai daqui: só o texto, quando a pessoa envia o formulário.
import { lerTexto, separarTurmas } from './logica.js';

const SO_NUMERO = /^\d{1,3}$/;
/** Os pedaços soltos do PDF viram linhas: mesma altura, da esquerda para a direita. Duas colunas de itens saem uma depois da outra. */
export function montarLinhas(pedacos) {
  const itens = pedacos.filter((i) => i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10 })).sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas = [];
  for (const i of itens) {
    const l = linhas.at(-1);
    if (l && Math.abs(l.y - i.y) < Math.max(3, Math.min(l.h, i.h) * 0.45)) l.p.push(i); else linhas.push({ y: i.y, h: i.h, p: [i] });
  }
  const partes = linhas.map(({ p, y, h }) => {
    const saida = [];
    for (const i of p.sort((a, b) => a.x - b.x)) {
      const u = saida.at(-1); const vao = u ? i.x - u.fim : 0;
      if (u && vao < i.h * (SO_NUMERO.test(u.s.trim()) ? 0.6 : 1.6)) { u.s += (vao > i.h * 0.15 && !/\s$/.test(u.s) && !/^\s/.test(i.s) ? ' ' : '') + i.s; u.fim = Math.max(u.fim, i.x + i.w); } else saida.push({ s: i.s, x: i.x, fim: i.x + i.w });
    }
    return Object.assign(saida.map((v) => ({ ...v, s: v.s.replace(/\s+/g, ' ').trim() })).filter((v) => v.s), { y, h });
  }).filter((l) => l.length);
  const inicioDeItem = (v) => /^[^\p{L}\d]{0,3}\d{1,3}\s*[-–x.]?\s*\(?\p{L}{2}/u.test(v.s); const direitas = partes.filter((l) => l.length > 1 && /\p{L}{2}/u.test(l[0].s) && inicioDeItem(l.at(-1))).map((l) => l.at(-1).x).sort((a, b) => a - b);
  const meio = direitas[Math.floor(direitas.length / 2)]; const colunas = direitas.filter((x) => Math.abs(x - meio) < 20).length > 3;
  if (colunas) {
    const lado = (teste) => partes.map((l) => l.filter(teste)).filter((l) => l.length).map(juntar);
    return [...lado((v) => v.x < meio - 20), ...lado((v) => v.x >= meio - 20)];
  }
  return tabela(partes) ?? partes.map(juntar);
}
/** Em tabela, a descrição pode ocupar duas ou três linhas, com o número no meio da altura. O espaço entre as células diz onde cada uma acaba. */
function tabela(partes) {
  const numeros = partes.flatMap((l) => l.flatMap((v, k) => (SO_NUMERO.test(v.s) && (k === 0 || k === l.length - 1) ? [{ v, y: l.y, meio: (v.x + v.fim) / 2 }] : [])));
  const naColuna = (a) => numeros.filter((b) => Math.abs(a.meio - b.meio) < 12); const deColuna = numeros.filter((a) => naColuna(a).length > 1); if (deColuna.length < 2) return null;
  const direita = Math.max(...deColuna.map((a) => a.meio)); const quantos = deColuna.filter((a) => Math.abs(a.meio - direita) < 12); const fora = new Set(deColuna.map((a) => a.v));
  const blocos = [];
  for (const l of partes) {
    const texto = l.filter((v) => !fora.has(v)); if (!texto.length) continue;
    const b = blocos.at(-1); if (b && b.fim - l.y < l.h * 1.36) { b.linhas.push(l); b.textos.push(texto); b.fim = l.y; } else blocos.push({ topo: l.y, fim: l.y, h: l.h, linhas: [l], textos: [texto] });
  }
  return blocos.flatMap((b) => {
    const dele = quantos.filter((a) => a.y <= b.topo + b.h * 0.6 && a.y >= b.fim - b.h * 0.6);
    return dele.length === 1 ? [`${dele[0].v.s} ${b.textos.flat().map((v) => v.s).join(' ')}`] : b.linhas.map(juntar);
  });
}
/** Tabela: "4 | Caderno", "Caderno | 4" e "1 | Caderno | 4", em que o primeiro número é só a ordem. */
function juntar(l) {
  const t = l.map((v) => v.s); if (t.length > 1 && SO_NUMERO.test(t.at(-1)) && t.some((s) => /\p{L}{2}/u.test(s))) return `${t.slice(SO_NUMERO.test(t[0]) ? 1 : 0, -1).join(' ')} – ${t.at(-1)}`;
  return t.join(' ');
}

let biblioteca;
async function abrir(arquivo) {
  biblioteca ??= import('/pdf/pdf.min.mjs').then((p) => { p.GlobalWorkerOptions.workerSrc = '/pdf/pdf.worker.min.mjs'; return p; }).catch((e) => { biblioteca = null; throw e; });
  const tarefa = (await biblioteca).getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), disableFontFace: true, isEvalSupported: false, useWasm: false, stopAtErrors: false });
  try {
    const doc = await tarefa.promise; const linhas = [];
    for (let k = 1; k <= Math.min(doc.numPages, 40); k++) linhas.push(...montarLinhas((await (await doc.getPage(k)).getTextContent()).items));
    return linhas.join('\n');
  } finally { await tarefa.destroy(); }
}

/** Uma lista por turma, só com as linhas que são material. */
export async function lerPdfs(arquivos) {
  const listas = []; const falhas = [];
  for (const f of arquivos) {
    try {
      if (f.size > 25_000_000) throw new Error('grande');
      const texto = await abrir(f); const achadas = separarTurmas(texto).map((t) => ({ ...t, arquivo: f.name, linhas: lerTexto(t.texto).map((i) => i.linha) })).filter((t) => t.linhas.length);
      if (achadas.length) listas.push(...achadas); else falhas.push({ nome: f.name, motivo: texto.trim().length < 40 ? 'foto' : 'vazio' });
    } catch (e) { falhas.push({ nome: f.name, motivo: e?.message === 'grande' ? 'grande' : e?.name === 'PasswordException' ? 'senha' : 'erro' }); }
  }
  return { listas, falhas };
}
