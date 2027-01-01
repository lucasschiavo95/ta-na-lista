// A tabela de preços que sai do sistema de caixa: colunas em qualquer ordem, nomes abreviados e várias marcas do mesmo produto.
// Nada daqui é guardado sem a papelaria conferir: um preço na coluna errada viraria um orçamento errado.
import { centavos, itemDoCatalogo, lerTabela, montarItem, normal, reconhecer } from './logica.js';

const ABREVIADO = [
  [/\bcad(ern)?\b/g, 'caderno'], [/\buniv(ers)?\b/g, 'universitario'], [/\bbroch\b/g, 'brochura'], [/\bquadr\b/g, 'quadriculado'], [/\bcalig\b/g, 'caligrafia'], [/\bdes\b/g, 'desenho'],
  [/\blap\b/g, 'lapis'], [/\b(can|canet|cnt)\b/g, 'caneta'], [/\besf(erog?)?\b/g, 'esferografica'], [/\bhidro?g\b/g, 'hidrografica'], [/\bborr\b/g, 'borracha'], [/\bapont\b/g, 'apontador'],
  [/\bteso?u?r?\b/g, 'tesoura'], [/\breg\b/g, 'regua'], [/\bpinc\b/g, 'pincel'], [/\btransf\b/g, 'transferidor'], [/\bmoch\b/g, 'mochila'], [/\betiq\b/g, 'etiqueta'], [/\bmarca ?tx?t\b/g, 'marca texto'],
  [/\bpap\b/g, 'papel'], [/\bsulf\b/g, 'sulfite'], [/\bpast\b/g, 'pasta'], [/\belast\b/g, 'elastico'], [/\bades\b/g, 'adesiva'], [/\bbast\b/g, 'bastao'], [/\b(bca|brca)\b/g, 'branca'], [/\bmass(a)? mod\w*/g, 'massa de modelar'],
  [/\bcom ?dep\b/g, 'com deposito'], [/\bs\/ ?/g, 'sem '], [/\bp\/ ?/g, 'para '], [/\bgde?\b/g, 'grande'], [/\bpeq\b/g, 'pequeno'], [/\b(\d+) ?(f|fl|fls|fol)\b/g, '$1 folhas'],
  [/\b(\d+) ?m(at)?\b(?=.*(folhas|caderno))/g, '$1 materias'], [/\b(\d+)x1\b/g, '$1 materias'],
];
const CORES = /\b(6|8|10|12|18|24|36|48|60) ?(c|cr|crs|cor)\b/g;
/** "LAPIS COR 24C FABER" → "lapis de cor 24 cores faber". Só para reconhecer: na tela fica o nome que a loja usa. */
export function porExtenso(nome) {
  let t = normal(nome).replace(/_/g, ' ');
  for (const [de, para] of ABREVIADO) t = t.replace(de, para);
  if (/lapis|caneta|giz|guache|massa|aquarela|cola/.test(t)) t = t.replace(CORES, '$1 cores');
  if (/caneta/.test(t)) t = t.replace(/\baz\b/g, 'azul').replace(/\b(pt|pta|prt)\b/g, 'preta').replace(/\b(vm|verm)\b/g, 'vermelha');
  return t.replace(/\s+/g, ' ').trim();
}

/** Marcas de papelaria comuns no Brasil. Só o que está aqui vira marca: palavra desconhecida pode ser cor, tamanho ou coleção. */
const MARCAS = 'Tilibra|Jandaia|Foroni|Spiral|Credeal|São Domingos|Faber-Castell|Bic|Compactor|Pilot|Stabilo|Maped|Mercur|Acrilex|Pritt|Tenaz|Cascola|Cascorez|Tramontina|Mundial|Acrimet|Waleu|Dello|DAC|Polibras|Chamex|Chamequinho|Report|Leo&Leo|Tris|Multicolor|Molin|BRW|CIS|Sestini|Xeryus|Luxcel|Casio|Pentel|Staedtler|Giotto|Norma|Labra|Ecole|Leonora|Jocar|Adere|Scotch|Post-it|Canson|Tigre|Condor|Newpen|Radex|Masterprint|Bismark|Michaelis|Grow|Toy Mix|Koala|Romitec|VMP|Kaz|Sertic|Goller|Bacchi|Piratininga'.split('|')
  .map((m) => [m, new RegExp(`\\b${normal(m).replace(/[^a-z0-9]+/g, '[^a-z0-9]*')}\\b`)]);
const APELIDOS = [[/\bfaber\b/, 'Faber-Castell'], [/\bleo ?(e|n)? ?leo\b/, 'Leo&Leo'], [/\bs\.? ?domingos\b/, 'São Domingos']];
export const acharMarca = (nome) => { const t = normal(nome); return MARCAS.find(([, r]) => r.test(t))?.[0] ?? APELIDOS.find(([r]) => r.test(t))?.[1] ?? ''; };

export const MAX_LINHAS = 10_000;

/** Preço de uma caixa fechada não serve para um produto vendido por unidade. */
const UNITARIO = /^(caneta|lapis-preto|lapis-6b|borracha|apontador|marca-texto|cola|regua|tesoura|cartolina|papel-|eva|corretivo|envelope)/;
const FECHADO = /\b(cx|caixa|display|dz|duzia|fardo|pct|pacote|pote|blister)\b( ?(com|de|c))? ?\d{2,}\b/;
const SERVICO = /refriger|biscoito|chocolate|bala\b|salgad|recarga|xerox|impressao|encaderna|plastifica|brinquedo/;

const DINHEIRO = /^(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d{1,6})(?:[.,]\d{1,2})?$/;
const COM_CENTAVOS = /[.,]\d{1,2}$/;
const dinheiro = (v) => (DINHEIRO.test(v ?? '') ? centavos(v) : null);
const semAspas = (c) => c.trim().replace(/^"(.*)"$/s, '$1').replace(/""/g, '"').trim();

/** Tabulação (cópia da planilha), ponto e vírgula, barra ou CSV com aspas. */
function emColunas(texto) {
  const linhas = String(texto).split(/\r?\n/).filter((l) => l.trim()); const conta = (r) => linhas.filter((l) => r.test(l)).length;
  const corte = [/\t/, /;/, /\|/].find((r) => conta(r) > linhas.length / 2);
  if (corte) return linhas.map((l) => l.replace(/^\||\|$/g, '').split(corte).map(semAspas));
  if (conta(/","|",|,"/) > linhas.length / 2) return linhas.map((l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => semAspas(m[1])));
  // CSV sem aspas, com ponto nos centavos: "1,Borracha branca,1.50".
  if (conta(/,\s*(?:R\$\s*)?\d+\.\d{2}\s*(?:,|$)/) > linhas.length / 2) return linhas.map((l) => l.split(',').map(semAspas));
  if (conta(/\S {2,}\S/) > linhas.length / 2) return linhas.map((l) => l.trim().split(/ {2,}/).map(semAspas));
  return linhas.map((l) => [l.trim()]);
}

/** Qual coluna é o nome e qual é o preço. O título manda; sem título, vale o que há dentro. */
export function acharColunas(tabela) {
  const largura = Math.max(...tabela.map((l) => l.length)); const colunas = [...Array(largura).keys()];
  const titulo = tabela.slice(0, 8).findIndex((l) => l.some((c) => /descri|produto|nome|\bname\b|mercadoria|^item$/.test(normal(c))) && l.some((c) => /preco|price|valor|venda|varejo|economic/.test(normal(c))));
  const corpo = tabela.slice(titulo + 1); const t = titulo < 0 ? [] : tabela[titulo].map(normal);
  const parte = (c, teste) => corpo.filter((l) => teste(l[c] ?? '')).length / Math.max(1, corpo.length);
  const letras = colunas.map((c) => corpo.reduce((s, l) => s + (l[c]?.match(/\p{L}/gu)?.length ?? 0), 0));
  const tituloDoNome = [/descri/, /nome|produto|\bname\b|mercadoria/, /^item$/].map((r) => t.findIndex((c) => r.test(c) && !/^(cod|id\b|ref|sku|ean)/.test(c))).find((c) => c >= 0);
  const nome = tituloDoNome ?? letras.indexOf(Math.max(...letras));
  const dePreco = colunas.filter((c) => c !== nome && parte(c, (v) => DINHEIRO.test(v)) > 0.6 && (t[c] ? /preco|price|valor|venda|varejo|economic|complet|vista/.test(t[c]) && !/custo|compra|atacado|estoque|total|margem|quant|promo|oferta|caixa|\bcx\b|fardo|pacote|minimo/.test(t[c]) : parte(c, (v) => DINHEIRO.test(v) && COM_CENTAVOS.test(v)) > 0.6));
  const eco = t.findIndex((c) => /economic/.test(c)); const comp = t.findIndex((c) => /complet/.test(c));
  if (eco >= 0) return { titulo, nome, eco, comp, certeza: true };
  const venda = dePreco.find((c) => /venda|varejo|unit/.test(t[c] ?? ''));
  // Sem título e com duas colunas de dinheiro, o sistema põe o custo antes da venda.
  return { titulo, nome, eco: venda ?? (titulo < 0 ? dePreco.at(-1) : dePreco[0]) ?? -1, comp: -1, certeza: titulo >= 0 && dePreco.length > 0 };
}

/** Colunas de dinheiro que não são "econômico" e "completo": atacado, promoção ou caixa fechada não podem virar opção para a família. */
const OUTRO_PRECO = /custo|compra|estoque|atacado|varejo|promo|oferta|caixa|\bcx\b|fardo|unit|margem|minimo/;
const semCodigo = (nome) => nome.replace(/^(?:0\d{2,13}|\d{4,14})\s*[-–]?\s+/, '').replace(/\s+(UN|PC|PÇ|CX|PCT|KG|MT)\.?$/, '').replace(/\s+/g, ' ').trim();

/**
 * Lê a tabela inteira. `simples` = nome e um ou dois preços, do jeito que o site pede: pode guardar direto.
 * Senão, devolve `grupos` (um por produto do site, com as linhas de onde veio) e `outros` (o que não é material conhecido).
 */
export function lerPlanilha(texto, escolha = null) {
  const tabela = emColunas(texto); if (tabela.length > MAX_LINHAS + 8) return { simples: false, demais: true };
  if (!tabela.length) return { simples: true, linhas: [], erros: [] };
  const achadas = acharColunas(tabela); const largura = Math.max(...tabela.map((l) => l.length));
  const soNumero = tabela.filter((l) => /^\d+$/.test(l[0])).length > tabela.length / 2;
  // "Caderno, 34, 18,90": a segunda coluna é estoque, não preço.
  const temEstoque = largura === 3 && tabela.filter((l) => /^\d+$/.test(l[1] ?? '') && DINHEIRO.test(l[2] ?? '') && COM_CENTAVOS.test(l[2])).length > tabela.length / 2;
  const porEspacos = largura > 1 && !/[\t;|]/.test(texto) && !/",|,"/.test(texto);
  if (!escolha && !porEspacos && largura <= 3 && achadas.nome === 0 && !soNumero && !temEstoque && !OUTRO_PRECO.test(normal(tabela[Math.max(0, achadas.titulo)].join(' ')))) {
    const lido = lerTabela(largura > 1 ? tabela.map((l) => l.map((c) => c.replace(/[\t;]/g, ' ')).join('\t')).join('\n') : texto); const limpas = lido.linhas.map((l) => ({ ...l, nome: semCodigo(l.nome) }));
    // Copiado de um PDF: toda linha começa com o código do produto.
    if (lido.linhas.filter((l) => semCodigo(l.nome) !== l.nome).length > lido.linhas.length / 2) lido.linhas = limpas;
    if (!limpas.some((l) => l.nome !== normal(l.nome) && l.nome === l.nome.toUpperCase() && /[A-Z]{3}/.test(l.nome)) || limpas.length < 4) return { simples: true, linhas: lido.linhas, erros: lido.erros };
    return { simples: false, colunas: null, ...agrupar(limpas), lidas: limpas.length, erros: lido.erros };
  }
  const valida = (c) => (Number.isInteger(c) && c >= 0 && c < largura ? c : -1);
  const col = escolha ? { titulo: achadas.titulo, nome: valida(escolha.nome), eco: valida(escolha.eco), comp: valida(escolha.comp), certeza: true } : achadas;
  const linhas = []; const erros = [];
  for (const l of tabela.slice(col.titulo + 1)) {
    const nome = semCodigo(l[col.nome] ?? '').slice(0, 120); const eco = dinheiro(l[col.eco]); const comp = col.comp >= 0 && col.comp !== col.eco ? dinheiro(l[col.comp]) : null;
    if (/\p{L}{2}/u.test(nome) && (eco !== null || comp !== null)) linhas.push({ nome, eco, comp }); else erros.push(l.join(' ').slice(0, 80));
  }
  const exemplo = tabela[col.titulo + 1] ?? [];
  const opcoes = [...Array(largura).keys()].map((c) => ({ c, titulo: (col.titulo >= 0 && tabela[col.titulo][c]) || `Coluna ${c + 1}`, exemplo: (exemplo[c] ?? '').slice(0, 40) }));
  return { simples: false, colunas: { ...col, opcoes }, ...agrupar(linhas), lidas: linhas.length, erros };
}

const linhasDiretas = (grupos, id) => grupos.has(id) && !grupos.get(id).porMedida;
/** A marca de cada preço, tirada da linha de onde ele veio. Duas marcas com o mesmo preço: não dá para prometer uma delas. */
function comMarcas(g) {
  const de = (valor) => { const m = new Set(g.de.filter((d) => valor !== null && (d.eco === valor || d.comp === valor)).map((d) => acharMarca(d.nome))); return m.size === 1 ? [...m][0] : ''; };
  return { ...g, marcas: { eco: de(g.eco), comp: de(g.comp) } };
}
/** Junta as marcas do mesmo produto: a mais barata é a opção econômica, e a mais cara, a completa. */
function agrupar(linhas) {
  const grupos = new Map(); const outros = [];
  for (const { nome, eco, comp } of linhas) {
    const extenso = porExtenso(nome); const i = montarItem({ linha: extenso, nome: extenso, qtd: 1 });
    const conhecido = i.codigo.startsWith('proprio:') ? i.nome !== extenso.charAt(0).toUpperCase() + extenso.slice(1) : itemDoCatalogo(i.codigo);
    if (!conhecido || SERVICO.test(extenso) || (UNITARIO.test(i.codigo) && FECHADO.test(extenso))) { outros.push({ nome, eco, comp }); continue; }
    if (!grupos.has(i.codigo)) grupos.set(i.codigo, { codigo: i.codigo, nome: i.nome, de: [] });
    grupos.get(i.codigo).de.push({ nome, eco, comp });
  }
  // A lista da escola costuma pedir só "cola em bastão". Se a tabela só tem 10 g e 40 g, elas servem para o pedido sem medida.
  for (const g of [...grupos.values()]) {
    const base = g.codigo.startsWith('proprio:') && itemDoCatalogo(reconhecer(g.nome)); if (!base || /\d/.test(base.nome) || linhasDiretas(grupos, base.id)) continue;
    grupos.set(base.id, { codigo: base.id, nome: base.nome, porMedida: true, de: [...(grupos.get(base.id)?.de ?? []), ...g.de] });
  }
  const prontos = [...grupos.values()].map((g) => {
    const valores = g.de.flatMap((d) => [d.eco, d.comp]).filter((v) => v !== null); const [menor, maior] = [Math.min(...valores), Math.max(...valores)];
    return comMarcas({ ...g, eco: menor, comp: maior === menor ? null : maior, de: g.de.sort((a, b) => (a.eco ?? a.comp) - (b.eco ?? b.comp)) });
  });
  return { grupos: prontos, outros };
}

const NAO_PESA = new Set('de da do das dos com para e ou em a o as os no na escolar grande tamanho cores cor folhas folha unidades unidade marca boa qualidade tipo material uso infantil un cx pct azul preto preta branco branca vermelho vermelha verde amarelo amarela rosa'.split(' '));
/** As palavras que dizem qual é o produto e os números que dizem qual medida. */
function tracos(texto) {
  const t = porExtenso(String(texto).replace(/\([^)]*\)/g, ' ')).replace(/\bn[º°o.]* ?(?=\d)/g, ' ').replace(/(\d)[.,](?=\d)/g, '$1_');
  return { palavras: (t.match(/[a-z]{2,}|\ba\d\b/g) ?? []).filter((p) => !NAO_PESA.has(p) && !/^(cm|mm|ml|kg|gr|mg)$/.test(p)), numeros: t.match(/(?<![a-z\d_])\d[\d_]*/g) ?? [], inteiro: t };
}
/** "rod" e "rodinha", "color" e "colorida": o sistema de caixa corta a palavra no meio. */
const mesma = (a, b) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a) || (a.length > 4 && b.length > 4 && a.slice(0, -1) === b.slice(0, -1))));

/**
 * Procura na planilha os itens das listas que ficaram sem preço. `de` só vem quando todas as palavras e medidas batem;
 * na dúvida vêm os `parecidos`, sem preço preenchido, para a papelaria decidir.
 */
export function procurarNaPlanilha(faltam, linhas) {
  const lidas = linhas.map((l) => ({ ...l, ...tracos(l.nome) })).filter((l) => l.palavras.length);
  const porInicio = Map.groupBy(lidas, (l) => l.palavras[0].slice(0, 3));
  return faltam.map((item) => {
    const { palavras, numeros } = tracos(item.nome); if (!palavras.length) return { ...item, de: [], parecidos: [], eco: null, comp: null };
    const perto = (porInicio.get(palavras[0].slice(0, 3)) ?? []).filter((l) => mesma(l.palavras[0], palavras[0]));
    const notas = perto.map((l) => {
      const batem = palavras.filter((p) => l.palavras.some((q) => mesma(p, q))).length; const medidas = numeros.every((x) => l.numeros.includes(x));
      return { l, nota: batem / palavras.length + (numeros.length && medidas ? 0.5 : 0), igual: batem === palavras.length && medidas && !FECHADO.test(l.inteiro) && (palavras.length > 1 || numeros.length > 0) };
    });
    const limpar = ({ nome, eco, comp }) => ({ nome, eco, comp }); const de = notas.filter((x) => x.igual).map((x) => limpar(x.l)).sort((a, b) => (a.eco ?? a.comp) - (b.eco ?? b.comp));
    const valores = de.flatMap((d) => [d.eco, d.comp]).filter((v) => v !== null); const [menor, maior] = [Math.min(...valores), Math.max(...valores)];
    return comMarcas({ ...item, de, eco: de.length ? menor : null, comp: de.length && maior !== menor ? maior : null, parecidos: de.length ? [] : notas.filter((x) => x.nota >= 0.5).sort((a, b) => b.nota - a.nota).slice(0, 3).map((x) => limpar(x.l)) });
  });
}
