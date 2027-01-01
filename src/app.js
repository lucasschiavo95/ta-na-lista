import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { renderSVG } from 'uqr';
import { checkPassword, hashPassword, newToken, senhaAntiga, tipoDeArquivo, tokenHash } from './auth.js';
import { DA_LOJA, fechada, fechadoNaLoja, feitoNaLoja, pago, temEmail } from './db.js';
import { createFila } from './fila.js';
import { centavos, codigoPara, precoValido, lerListas, doPreco, naOrdem, linkDaTurma, lerTexto, temMaterial, nomeDoCodigo, normal, orcaveis, precificar, preco, semPreco } from './logica.js';
import { MAX_LINHAS, lerPlanilha, porExtenso, procurarNaPlanilha } from './tabela.js';
import { isStripeAuthentic, isWebhookAuthentic } from './payments.js';
import * as views from './views.js';

const HORA = 3_600_000;
const MAX_ARQUIVOS = 4;
const MAX_ARQUIVO = 5_000_000;
const MAX_ENVIO = 12_000_000;
const MAX_LOGO = 1_000_000;
const MAX_ITENS = 150;
const MAX_LISTAS = 400;
const MAX_ACERVO = 2000;
const ler = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const JS = 'text/javascript; charset=utf-8';
const ASSETS = {
  '/fontes.css': ['public/fontes.css', 'text/css; charset=utf-8'],
  '/estilo.css': ['public/estilo.css', 'text/css; charset=utf-8'],
  '/app.js': ['public/app.js', JS],
  '/logica.js': ['src/logica.js', JS],
  '/pdf.js': ['src/pdf.js', JS],
  '/pdf/pdf.min.mjs': ['public/pdf/pdf.min.mjs', JS],
  '/pdf/pdf.worker.min.mjs': ['public/pdf/pdf.worker.min.mjs', JS],
  '/pdf/LICENSE': ['public/pdf/LICENSE', 'text/plain; charset=utf-8'],
  '/icone.svg': ['public/icone.svg', 'image/svg+xml'],
  '/app.webmanifest': ['public/app.webmanifest', 'application/manifest+json; charset=utf-8'],
  ...Object.fromEntries([180, 192, 512].map((t) => [`/icone-${t}.png`, [`public/icone-${t}.png`, 'image/png']])),
  '/cartao.png': ['public/cartao.png', 'image/png'],
  ...Object.fromEntries(Object.keys(views.CORES).map((c) => [`/cartao-${c}.png`, [`public/cartao-${c}.png`, 'image/png']])),
  '/fonts/lexend.woff2': ['public/fonts/lexend.woff2', 'font/woff2'],
  '/fonts/algarismos.woff2': ['public/fonts/algarismos.woff2', 'font/woff2'],
  '/fonts/atkinson.woff2': ['public/fonts/atkinson.woff2', 'font/woff2'],
  '/fonts/kalam.woff2': ['public/fonts/kalam.woff2', 'font/woff2'],
  '/exemplo/app.js': ['demo/app.js', JS],
  '/exemplo/logica.js': ['src/logica.js', JS],
  '/exemplo/algarismos.woff2': ['public/fonts/algarismos.woff2', 'font/woff2'],
  '/exemplo/estilo.css': ['public/estilo.css', 'text/css; charset=utf-8'],
};
for (const [url, [path, type]] of Object.entries(ASSETS)) { const body = ler(path); ASSETS[url] = { type, body, menor: /^(text|image\/svg|application)/.test(type) ? gzipSync(body, { level: 9 }) : null, marca: `W/"${createHash('sha256').update(body).digest('base64url').slice(0, 16)}"` }; }
const EXEMPLO = ler('demo/index.html').toString().replace(/<link rel="stylesheet"[^>]*>/, '<link rel="stylesheet" href="/fontes.css"><link rel="icon" href="/icone.svg"><meta name="description" content="Experimente o Tá na Lista sem criar conta: peça um orçamento como família e veja o pedido chegar na papelaria. Os preços são de exemplo.">').replace('<title>Tá na Lista</title>', '<title>Exemplo | Tá na Lista</title>');
const CSP = "default-src 'none'; style-src 'self'; script-src 'self'; worker-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const SEGURANCA = {
  'content-security-policy': CSP,
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  // O link de um pedido é o acesso a ele: não pode vazar para outros sites.
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cache-control': 'no-store',
};

class HttpError extends Error {
  constructor(status, titulo, texto) { super(titulo); Object.assign(this, { status, titulo, texto }); }
}
const OUTRA_REDE = 'Chegaram muitas listas desta mesma rede na última hora. Troque o Wi-Fi pela internet do celular e mande de novo, ou espere um pouco.';
const naoAchei = () => new HttpError(404, 'Página não encontrada', 'O link pode estar errado, ou o pedido pode já ter sido apagado.');

export function createLimitador(agora = Date.now) {
  const vezes = new Map();
  return {
    pode(chave, max) {
      const recentes = (vezes.get(chave) ?? []).filter((t) => t > agora() - HORA);
      if (recentes.length >= max) return false;
      recentes.push(agora());
      vezes.set(chave, recentes);
      return true;
    },
    limpar() { for (const [chave, t] of vezes) if (t.at(-1) <= agora() - HORA) vezes.delete(chave); },
  };
}

const umaLinha = (v) => String(v ?? '').replace(/[\s\p{C}]+/gu, ' ').trim();
const lerNome = (v) => { const s = umaLinha(v); return s.length >= 2 && s.length <= 60 ? s : null; };
const lerEmail = (v) => { const s = umaLinha(v).toLowerCase(); return s.length <= 120 && /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[^\s@<>"]+$/.test(s) ? s : null; };
const lerSenha = (v) => (typeof v === 'string' && v.length >= 10 && v.length <= 200 ? v : null);
/** Só os números, com DDD. */
export function lerWhatsapp(v) {
  const s = umaLinha(v); const d = s.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').replace(/^0(?=\d{10,11}$)/, '');
  return /^[\d\s()+.-]+$/.test(s) && /^[1-9]\d{9,10}$/.test(d) ? d : null;
}
const quantidade = (v, antes) => { const q = Number(v); return Number.isInteger(q) && q >= 1 && q <= 999 ? q : antes; };

async function corpo(req, max, dica = 'Mande menos coisa de cada vez.') {
  const partes = []; let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > max) throw new HttpError(413, 'Grande demais', dica);
    partes.push(parte);
  }
  return Buffer.concat(partes);
}
const formulario = async (req, max = 300_000) => new URLSearchParams((await corpo(req, max)).toString('utf8'));
async function envio(req) {
  const body = await corpo(req, MAX_ENVIO, 'Mande menos fotos de cada vez, ou digite a lista.');
  try {
    return await new Response(body, { headers: { 'content-type': req.headers['content-type'] ?? '' } }).formData();
  } catch { throw new HttpError(400, 'Formulário inválido', 'Volte e tente de novo.'); }
}
const resumo = (s) => createHash('sha256').update(s).digest();

export function createApp({ config, db, leitor = null, payments = null, log = console }) {
  config = { ...config, fotos: Boolean(leitor) }; // sem a chave de leitura, o site não promete ler fotos
  const limitador = createLimitador();
  const fila = createFila();
  const ultimaConsulta = new Map();
  const seguro = config.publicUrl.startsWith('https:');

  const ip = (req) => (config.trustProxy && req.headers[config.trustProxy]?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const limite = (chave, max, dica = 'Espere uma hora e tente de novo.') => { if (!limitador.pode(chave, max)) throw new HttpError(429, 'Muitas tentativas', dica); };
  const existe = (v) => { if (!v) throw naoAchei(); return v; };
  const page = (body, status = 200, headers) => ({ status, type: 'text/html; charset=utf-8', body, headers });
  const json = (v) => ({ status: 200, type: 'application/json', body: JSON.stringify(v) });
  const ir = (location, headers) => ({ status: 303, headers: { location, ...headers }, body: '' });
  const base = (req) => config.publicUrl || `http://${/^[\w.:-]+$/.test(req.headers.host ?? '') ? req.headers.host : 'localhost'}`;

  /* ----- Sessão ----- */
  const nomeCookie = seguro ? '__Host-sessao' : 'sessao';
  const cookie = (v, idade) => ({ 'set-cookie': `${nomeCookie}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${idade}${seguro ? '; Secure' : ''}` });
  const token = (req) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${nomeCookie}=`))?.slice(nomeCookie.length + 1);
  /** Entrou para cadastrar, a pedido da papelaria: vê a loja como em uma montagem, e só enquanto ela deixar. */
  const visita = (loja) => (loja?.ajuda ? { ...loja, montagem: 1, visita: true } : undefined);
  const lojaAtual = (req) => { const t = token(req); return t ? db.lojaDoToken(tokenHash(t), 'sessao') ?? visita(db.lojaDoToken(tokenHash(t), 'ajuda')) : undefined; };
  const deNovo = (loja) => (loja.visita ? visita(db.loja(loja.id)) : db.loja(loja.id));
  const abrirSessao = (lojaId, dias = 30, para = '/painel', tipo = 'sessao') => { const t = newToken(); db.addToken(tokenHash(t), lojaId, tipo, dias * 24 * HORA); return ir(para, cookie(t, dias * 86_400)); };
  const exigirLoja = (req) => { const l = lojaAtual(req); if (!l) throw Object.assign(new HttpError(303, '', ''), { destino: '/entrar' }); return l; };
  const meuPedido = (req, id) => {
    const loja = exigirLoja(req); const p = existe(db.pedido(id));
    if (p.loja_id !== loja.id || !DA_LOJA.includes(p.etapa)) throw naoAchei();
    return { loja, p };
  };
  const exigirAdmin = (req) => {
    if (!config.adminPassword) throw naoAchei();
    const [tipo, valor] = (req.headers.authorization ?? '').split(' ');
    const dado = tipo === 'Basic' ? Buffer.from(valor ?? '', 'base64').toString('utf8') : '';
    if (timingSafeEqual(resumo(dado), resumo(`admin:${config.adminPassword}`))) return;
    if (dado) limite(`admin:${ip(req)}`, 20);
    throw Object.assign(new HttpError(401, 'Acesso restrito', 'Entre com a senha da administração.'), { headers: { 'www-authenticate': 'Basic realm="Ta na Lista"' } });
  };

  /* ----- Leitura das fotos ----- */
  const limiteDeLeituras = (loja) => (pago(loja) ? config.leiturasPlano : config.leiturasTeste);
  const podeFoto = (loja) => Boolean(leitor) && loja.leituras < limiteDeLeituras(loja);
  function lerNaFila(id, lojaId) {
    fila.por(async () => {
      try {
        const { itens, uso } = await leitor(db.arquivosInteiros(id));
        db.somarUso(lojaId, uso);
        if (itens.length && db.pedido(id)?.origem.startsWith('#')) return void db.listaLida(id, itens.slice(0, MAX_ITENS));
        db.mudar(id, ['lendo'], (p) => Object.assign(p, itens.length ? { etapa: 'revisando', itens, erro: null } : { etapa: 'erro', erro: 'Não encontramos itens de material nessa foto. Mande outra, com a folha inteira e boa luz.' }));
      } catch (err) {
        log.error(`Leitura falhou: ${err.name} ${err.status ?? ''} ${err.mensagem ? err.message : ''}`);
        db.devolverLeitura(lojaId);
        db.mudar(id, ['lendo'], (p) => Object.assign(p, { etapa: 'erro', erro: err.mensagem ?? 'A leitura falhou do nosso lado. Tente de novo ou digite a lista.' }));
      }
    });
  }

  /** Valida as fotos do formulário e gasta uma leitura. Devolve { erro } ou { arquivos }. */
  async function receberFotos(form, loja) {
    const enviados = form.getAll('fotos').filter((f) => f instanceof File && f.size);
    if (!enviados.length) return { erro: 'Escolha uma foto ou digite a lista.' };
    if (enviados.length > MAX_ARQUIVOS) return { erro: `Mande até ${MAX_ARQUIVOS} fotos de cada vez.` };
    const arquivos = [];
    for (const f of enviados) {
      const bytes = Buffer.from(await f.arrayBuffer()); const tipo = tipoDeArquivo(bytes);
      if (!tipo) return { erro: 'Use fotos JPG, PNG ou WebP, ou um PDF.' };
      if (bytes.length > MAX_ARQUIVO) return { erro: 'Cada arquivo pode ter até 5 MB. Mande uma foto menor.' };
      arquivos.push({ tipo, bytes });
    }
    if (!leitor || fila.tamanho() > 100 || !db.gastarLeitura(loja.id, limiteDeLeituras(loja))) return { erro: 'A leitura de fotos não está disponível agora. Digite a lista.' };
    return { arquivos };
  }

  /** Lista digitada ou em foto, da família ou do balcão. Devolve { erro } ou { id } do rascunho. */
  async function receberLista(form, loja, mais = {}) {
    const texto = form.get('texto');
    if (typeof texto === 'string' && texto.trim()) {
      const itens = lerTexto(texto.slice(0, 6000));
      return temMaterial(itens) ? { id: db.criarPedido(loja.id, { ...mais, itens }) } : { erro: 'Não encontramos material nesse texto. Escreva um item por linha, com a quantidade na frente.' };
    }
    const { erro, arquivos } = await receberFotos(form, loja);
    if (erro) return { erro };
    const id = db.criarPedido(loja.id, { ...mais, arquivos });
    lerNaFila(id, loja.id);
    return { id };
  }

  /* ----- Pagamento ----- */
  async function conferirPagamento(pg) {
    if (!pg || !payments || Date.now() - (ultimaConsulta.get(pg.id) ?? 0) < 3000) return false;
    ultimaConsulta.set(pg.id, Date.now());
    const status = await payments.status(pg.id);
    if (status === 'PAID') {
      ultimaConsulta.delete(pg.id);
      if (db.markPaid(pg.id, config.seasonEnd)) log.info('Venda confirmada');
      return true;
    }
    if (status !== 'PENDING') db.setPaymentStatus(pg.id, status);
    return false;
  }
  const tentarConferir = (pg) => conferirPagamento(pg).catch((err) => log.error(`Consulta do pagamento falhou: ${err.message}`));
  const semResposta = (loja) => fechada(loja, config.seasonEnd);
  const temporadaAcabou = () => views.recado({ config, titulo: 'A temporada terminou', texto: `O Tá na Lista funcionou até ${views.dia(config.seasonEnd)}. Quem já tem conta continua entrando para ver as listas e os preços.`, volta: '/entrar', rotulo: 'Entrar' });
  const podePagar = () => Boolean(payments) && Date.now() < config.seasonEnd;
  async function garantirCobranca(lojaId) {
    const aberto = db.pendingPayment(lojaId);
    if (aberto && aberto.expires_at > Date.now() + 300_000) return;
    // Uma cobrança antiga pode ter sido paga agora há pouco: confere antes de cobrar outra vez.
    if (aberto && await conferirPagamento(aberto)) return;
    const nova = await payments.cobrar({ amount: config.priceCents, externalId: `${lojaId}-${db.paymentCount(lojaId) + 1}`, description: 'Tá na Lista, pacote da temporada' });
    if (!Number.isFinite(nova.expiresAt)) nova.expiresAt = Date.now() + HORA;
    db.addPayment(lojaId, nova);
  }

  /* ----- Pedido ----- */
  const urlDaTurma = (req, loja, listas, l) => `${base(req)}/l/${loja.slug}/t/${linkDaTurma(listas, l)}`;
  /** Pedido feito a partir da lista de uma escola: a família pode repassar o link da turma. */
  const turmaDoPedido = (req, loja, p) => { const listas = p.origem ? db.listas(loja.id) : []; const l = listas.find((x) => `${x.escola}, ${x.turma}` === p.origem); return l && { nome: `${l.turma}, ${l.escola}`, link: urlDaTurma(req, loja, listas, l) }; };
  const telaFamilia = (req, p, extra = {}, status = 200) => {
    const loja = db.loja(p.loja_id); if (p.etapa === 'revisando') p.itens = precificar(p.itens, db.precos(loja.id));
    return page(views.pedidoDaFamilia({ config, p, loja, link: `${base(req)}/p/${p.id}`, turma: turmaDoPedido(req, loja, p), ...extra }), status);
  };
  /** O que já tem em casa, as quantidades e os itens escritos depois. */
  function riscar(p, form) {
    p.itens.forEach((i, x) => { i.tenho = form.has(`tenho${x}`); i.qtd = quantidade(form.get(`qtd${x}`), i.qtd); });
    p.itens.push(...lerTexto((form.get('extra') ?? '').slice(0, 2000)).map((i) => ({ ...i, extra: true })));
    p.itens = p.itens.slice(0, MAX_ITENS);
  }
  const paraOrcar = (p, precos) => ({ etapa: 'orcar', pedido_em: Date.now(), itens: precificar(p.itens, precos).map(({ acabou, ...i }) => (acabou ? { ...i, falta: true } : i)) });
  /** Orçamento vencido, com os preços de hoje. O que não tem mais preço na tabela fica com o do orçamento antigo. */
  const renovar = (id) => db.mudar(id, ['enviado'], (p) => {
    if (!views.vencido(p)) return false;
    const precos = db.precos(p.loja_id);
    for (const i of p.itens) {
      const v = precos[i.codigo]; if (!v) continue;
      if ((v.eco ?? v.comp ?? null) !== null) Object.assign(i, doPreco(v));
      if (v.falta) i.falta = true;
    }
    Object.assign(p, { etapa: 'orcar', pedido_em: Date.now() });
  });
  /** Muda um pedido já confirmado: item que acabou, quantidade, opção ou item novo. Devolve o erro, se houver. */
  function ajustar(p, form, precos) {
    let mudou = false;
    p.itens.forEach((i, x) => {
      if (i.tenho || (i.falta && !i.saiu) || !form.has(`qtd${x}`)) return;
      const tirar = form.has(`tirar${x}`); const qtd = quantidade(form.get(`qtd${x}`), i.qtd); const opcao = form.has(`opcao${x}`) ? (form.get(`opcao${x}`) === 'comp' ? 'comp' : 'eco') : i.opcao;
      if (tirar === Boolean(i.saiu) && qtd === i.qtd && opcao === i.opcao) return;
      // Trocou, aumentou ou voltou para o pedido: alguém precisa pegar de novo na prateleira.
      if (opcao !== i.opcao || qtd > i.qtd || (i.saiu && !tirar)) i.separado = false;
      Object.assign(i, { qtd, opcao, falta: tirar, saiu: tirar }); mudou = true;
    });
    const novos = precificar(lerTexto((form.get('extra') ?? '').slice(0, 2000)), precos).map(({ acabou, ...i }) => ({ ...i, extra: true, opcao: 'eco' }));
    const sem = novos.filter((i) => preco(i, 'eco') === null);
    if (sem.length) return `Falta o preço de ${sem.map((i) => i.nome).join(', ')}. Cadastre em Preços e inclua de novo.`;
    if (p.itens.length + novos.length > MAX_ITENS) return `O pedido pode ter até ${MAX_ITENS} itens.`;
    p.itens.push(...novos);
    if (!orcaveis(p).length) return 'Para tirar tudo, volte e cancele o pedido.';
    if (!mudou && !novos.length) return null;
    Object.assign(p, { mudou_em: Date.now(), avisado_em: null });
    if (orcaveis(p).some((i) => !i.separado)) p.etapa = 'separar';
    return null;
  }
  const cancelar = (id, por) => db.mudar(id, ['separar', 'pronto'], (p) => { Object.assign(p, { etapa: 'cancelado', cancelado_em: Date.now(), cancelado_por: por }); });
  const completo = (p) => orcaveis(p).length > 0 && !semPreco(p).length;
  function fechar(p, form) {
    p.itens.forEach((i, x) => { i.opcao = form.get(`opcao${x}`) === 'comp' ? 'comp' : 'eco'; });
    Object.assign(p, { etapa: 'separar', confirmado_em: Date.now() });
  }
  const doBalcao = (req, id) => { const loja = exigirLoja(req); const p = existe(db.pedido(id)); if (p.loja_id !== loja.id || !feitoNaLoja(p)) throw naoAchei(); return { loja, p }; };
  const telaBalcao = (loja, extra = {}, status = 200) => page(views.balcao({ config, loja, listas: db.listas(loja.id), podeFoto: podeFoto(db.loja(loja.id)), ...extra }), status);
  const telaRascunho = (loja, p, extra = {}, status = 200) => page(views.rascunhoDoBalcao({ config, loja, p: p.etapa === 'revisando' ? { ...p, itens: precificar(p.itens, db.precos(loja.id)) } : p, ...extra }), status);
  function telaLoja(req, loja, p, erro, status = 200) {
    const precos = db.precos(loja.id);
    return page(views.pedidoDaLoja({ config, loja, p, precos, arquivos: db.arquivos(p.id), link: `${base(req)}/p/${p.id}`, erro }), status);
  }
  /** O preço de um campo. O que não dá para entender não vira preço: fica o que já valia. */
  const lerPreco = (form, campo, antes = null) => (precoValido(form.get(campo)) ? centavos(form.get(campo)) : antes);
  const naoLidos = (form) => [...form].filter(([k, v]) => /^(eco|comp):/.test(k) && !precoValido(v)).length;
  /** Enquanto a lista não foi respondida, vale a tabela de hoje. Depois de enviada, o preço é o que a família viu. */
  function precosDeHoje(p, precos) {
    for (const i of p.itens) {
      const v = precos[i.codigo]; if ((!p.enviado_em || preco(i, 'eco') === null) && v && preco(v, 'eco') !== null) Object.assign(i, doPreco(v));
      i.falta ??= Boolean(v?.falta); // depois que a papelaria salva o pedido, vale o que ela marcou nele
    }
    return p;
  }
  /** O nome que a loja escreve na tabela dela: "Cad univ" é o caderno universitário. */
  const codigoDaTabela = (nome, precos) => { const c = codigoPara(nome, precos); if (!c.startsWith('proprio:') || precos[c]) return c; const d = codigoPara(porExtenso(nome), precos); return d.startsWith('proprio:') ? c : d; };
  const lerVisto = (form) => { try { const v = JSON.parse(form.get('visto')); return Array.isArray(v) ? v : []; } catch { return []; } };
  /** Aplica ao pedido o que a papelaria digitou. A tela diz como recebeu cada item, e só vale o que mudou nela:
   * o resto fica como está agora, com o preço que outra pessoa acabou de corrigir. Devolve os itens que ganharam outro preço. */
  function aplicarPrecos(p, form, precos) {
    const visto = lerVisto(form); const mudados = new Set();
    p.itens.forEach((i, x) => {
      if (i.tenho || !form.has(`eco${x}`)) return;
      const [vEco, vComp, vQtd, vFalta, vNome] = Array.isArray(visto[x]) ? visto[x] : [i.eco, i.comp, i.qtd, i.falta ? 1 : 0, i.nome];
      const mexeu = (o, antes) => { const v = lerPreco(form, `${o}${x}`, antes ?? null); return v === (antes ?? null) ? i[o] ?? null : v; };
      const { eco, comp } = naOrdem({ eco: mexeu('eco', vEco), comp: mexeu('comp', vComp) });
      const mexeuNoPreco = eco !== (i.eco ?? null) || comp !== (i.comp ?? null); if (mexeuNoPreco) mudados.add(i);
      const escrito = umaLinha(form.get(`nome${x}`)).slice(0, 120); const nome = escrito === vNome ? i.nome : escrito;
      const q = quantidade(form.get(`qtd${x}`), vQtd); if (q !== vQtd) i.qtd = q;
      if (Number(form.has(`falta${x}`)) !== vFalta) i.falta = form.has(`falta${x}`); else i.falta = Boolean(i.falta);
      Object.assign(i, { eco, comp });
      if (nome && nome !== i.nome) {
        i.codigo = codigoPara(nome, precos);
        i.nome = precos[i.codigo]?.nome ?? nomeDoCodigo(i.codigo, nome);
        // Trocou o produto e não digitou outro preço: vale o preço do produto novo.
        if (!mexeuNoPreco) Object.assign(i, doPreco(precos[i.codigo])); else i.marcas = precos[i.codigo]?.marcas;
      }
    });
    return mudados;
  }
  /** Só o que foi digitado agora: um pedido antigo não pode levar a tabela de volta ao preço antigo. */
  const lembrarPrecos = (lojaId, p, mudados, precos) => db.guardarPrecos(lojaId, orcaveis(p).filter((i) => preco(i, 'eco') !== null && (mudados.has(i) || !precos[i.codigo] || preco(precos[i.codigo], 'eco') === null)).map((i) => [i.codigo, { nome: i.nome, eco: i.eco, comp: i.comp }]));

  /** Lista de escola, pedida sem mudar os itens, com tudo precificado: a loja pode deixar responder sozinha. */
  const respondeNaHora = (p, loja) => Boolean(loja.na_hora && p.origem && orcaveis(p).length && !p.itens.some((i) => i.extra) && !semPreco(p).length);
  const lerTitulo = (form) => ['escola', 'turma'].map((k) => umaLinha(form.get(k)).slice(0, 80));
  const limpar = (itens) => itens.filter((i) => !i.extra).map(({ linha, codigo, nome, qtd, coletivo }) => ({ linha, codigo, nome, qtd, coletivo, tenho: false }));
  function guardarListas(loja, novas) {
    if (db.listas(loja.id).length + novas.length > MAX_LISTAS) throw new HttpError(400, 'Listas demais', `Cada papelaria pode ter até ${MAX_LISTAS} listas. Apague as antigas.`);
    return db.guardarListas(loja.id, novas);
  }
  const comFotos = (p) => p && { ...p, arquivos: db.arquivos(p.id) };
  const codigosDasListas = (lojaId) => new Set(db.listas(lojaId).flatMap((l) => l.itens.map((i) => i.codigo)));
  /** Os itens das listas que ainda não têm preço, uma vez cada, começando pelos que travam mais listas. */
  function faltandoPreco(lojaId) {
    const precos = db.precos(lojaId); const vistos = new Map();
    for (const l of db.listas(lojaId)) for (const codigo of new Set(l.itens.map((i) => i.codigo))) {
      if (precos[codigo]?.falta || (precos[codigo]?.eco ?? precos[codigo]?.comp ?? null) !== null) continue;
      const v = vistos.get(codigo) ?? { codigo, nome: precos[codigo]?.nome ?? l.itens.find((i) => i.codigo === codigo).nome, listas: 0 };
      v.listas++; vistos.set(codigo, v);
    }
    return [...vistos.values()].sort((a, b) => b.listas - a.listas);
  }
  const telaListas = (loja, extra = {}, status = 200) => page(views.listas({ config, loja, listas: db.listas(loja.id).map((l) => ({ ...l, itens: precificar(l.itens, db.precos(loja.id)) })), leituras: db.leiturasDeLista(loja.id), podeFoto: podeFoto(db.loja(loja.id)), ...extra }), status);

  function telaLista(req, loja, id, extra = {}, status = 200) {
    const l = existe(db.lista(loja.id, id)); const precos = db.precos(loja.id);
    return page(views.umaLista({ config, loja, l: { ...l, itens: precificar(l.itens, precos) }, foto: comFotos(db.fotoDaLista(loja.id, id)), precos, link: urlDaTurma(req, loja, db.listas(loja.id), l), ...extra }), status);
  }

  const nomeDaLista = (l) => normal(`${l.escola}|${l.turma}`);
  const telaAdmin = (extra = {}, status = 200) => page(views.admin({ config, lojas: db.lojas().map((l) => (l.montagem || l.ajuda ? { ...l, faltam: faltandoPreco(l.id).length } : l)), receita: db.receita(), acervo: db.acervo().length, ...extra }), status);
  /** Depois que a papelaria cria a senha, ninguém entra na conta dela nem mexe no que é dela. */
  function lojaEmMontagem(req, id, comPedido = false) {
    exigirAdmin(req); const loja = existe(db.loja(id));
    if (!loja.montagem && !(comPedido && loja.ajuda)) throw new HttpError(403, 'A loja já é da papelaria', 'O acesso para montar acabou. Se ela quiser ajuda, pode pedir o cadastro das listas na própria conta.');
    return loja;
  }

  const rotas = [
    ['GET', /^\/$/, () => page(views.inicio({ config }))],
    ['GET', /^\/exemplo$/, () => ir('/exemplo/')],
    ['GET', /^\/exemplo\/$/, () => page(EXEMPLO, 200, { 'content-security-policy': CSP.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'") })],
    ['GET', /^\/privacidade$/, () => page(views.privacidade(config))],
    ['GET', /^\/termos$/, () => page(views.termos(config))],
    ['GET', /^\/saude$/, () => json({ ok: true })],
    ['GET', /^\/robots\.txt$/, () => ({ status: 200, type: 'text/plain', body: 'User-agent: *\nDisallow: /p/\nDisallow: /painel\nDisallow: /admin\n' })],

    /* Família */
    ['GET', /^\/l\/([\w-]+)$/, (req, slug) => { const loja = existe(db.lojaPorSlug(slug)); if (semResposta(loja)) return page(views.lojaFechada({ config, loja })); return page(views.mandarLista({ config, loja, listas: db.listas(loja.id), podeFoto: podeFoto(loja) })); }],
    ['GET', /^\/l\/([\w-]+)\/logo$/, (req, slug) => { const { tipo, bytes } = existe(db.logo(existe(db.lojaPorSlug(slug)).id)); return { status: 200, type: tipo, body: Buffer.from(bytes), headers: { 'cache-control': 'public, max-age=604800' } }; }],
    ['GET', /^\/l\/([\w-]+)\/t\/([\w-]+)$/, (req, slug, turma) => {
      const loja = existe(db.lojaPorSlug(slug)); if (semResposta(loja)) return page(views.lojaFechada({ config, loja })); const listas = db.listas(loja.id); const l = listas.find((x) => linkDaTurma(listas, x) === turma);
      return l ? page(views.umaTurma({ config, loja, l })) : ir(`/l/${slug}`);
    }],
    ['POST', /^\/l\/([\w-]+)\/lista$/, async (req, slug) => {
      const loja = existe(db.lojaPorSlug(slug)); if (semResposta(loja)) return ir(`/l/${slug}`); limite(`turma:${ip(req)}`, 300, OUTRA_REDE); // escolher uma lista pronta não custa nada, e muitas famílias saem pelo mesmo endereço
      const l = db.lista(loja.id, (await formulario(req)).get('lista') ?? '');
      if (!l) return page(views.mandarLista({ config, loja, listas: db.listas(loja.id), podeFoto: podeFoto(loja), erro: 'Escolha a escola e a turma.' }), 400);
      return ir(`/p/${db.criarPedido(loja.id, { itens: l.itens, origem: `${l.escola}, ${l.turma}` })}`);
    }],
    ['POST', /^\/l\/([\w-]+)$/, async (req, slug) => {
      const loja = existe(db.lojaPorSlug(slug)); if (semResposta(loja)) return ir(`/l/${slug}`);
      // Muitas famílias dividem o mesmo IP na rede do celular e no Wi-Fi da loja.
      limite(`lista:${ip(req)}`, 60, OUTRA_REDE);
      const form = await envio(req);
      const de = (erro) => page(views.mandarLista({ config, loja, listas: db.listas(loja.id), podeFoto: podeFoto(db.loja(loja.id)), erro, texto: String(form.get('texto') ?? '').slice(0, 6000) }), 400);
      const { erro, id } = await receberLista(form, loja);
      return erro ? de(erro) : ir(`/p/${id}`);
    }],
    ['GET', /^\/p\/([\w-]+)$/, (req, id) => { const p = db.pedido(id); return telaFamilia(req, existe(!p?.origem.startsWith('#') && p)); }],
    ['GET', /^\/p\/([\w-]+)\/status$/, (req, id) => { const p = existe(db.pedido(id)); return json({ etapa: p.etapa, mudou: p.mudou_em ?? '' }); }],
    ['GET', /^\/p\/([\w-]+)\/arquivo\/(\d)$/, (req, id, k) => {
      const a = existe(db.arquivo(id, Number(k)));
      return { status: 200, type: a.tipo, body: Buffer.from(a.bytes), headers: a.tipo === 'application/pdf' ? { 'content-disposition': 'attachment; filename="lista.pdf"' } : {} };
    }],
    ['POST', /^\/p\/([\w-]+)\/reler$/, (req, id) => {
      const p = existe(db.pedido(id)); const loja = db.loja(p.loja_id);
      if (!leitor || p.etapa !== 'erro' || p.tentativas >= 3 || !db.gastarLeitura(loja.id, limiteDeLeituras(loja))) return ir(p.origem.startsWith('#') ? '/listas' : feitoNaLoja(p) ? `/balcao/${id}` : p.etapa === 'erro' ? `/l/${loja.slug}` : `/p/${id}`);
      db.mudar(id, ['erro'], (q) => { Object.assign(q, { etapa: 'lendo', erro: null, tentativas: q.tentativas + 1 }); });
      lerNaFila(id, loja.id);
      return ir(p.origem.startsWith('#') ? '/listas' : feitoNaLoja(p) ? `/balcao/${id}` : `/p/${id}`);
    }],
    ['POST', /^\/p\/([\w-]+)\/pedir$/, async (req, id) => {
      const antes = existe(db.pedido(id)); const form = await formulario(req);
      const precos = db.precos(antes.loja_id);
      const incluir = form.get('acao') === 'incluir';
      const valores = { familia: umaLinha(form.get('familia')).slice(0, 60), whatsapp: umaLinha(form.get('whatsapp')).slice(0, 25) };
      const [familia, whatsapp] = [lerNome(valores.familia), lerWhatsapp(valores.whatsapp)];
      let erro;
      const p = db.mudar(id, ['revisando'], (q) => {
        riscar(q, form);
        if (incluir) return void Object.assign(q, { familia: valores.familia, whatsapp: whatsapp ?? '' });
        if (!q.itens.some((i) => !i.tenho)) erro = 'Deixe pelo menos um item sem marcar.';
        else if (!familia) erro = 'Escreva o seu nome.';
        else if (!whatsapp) erro = 'Confira o WhatsApp: use o DDD e o número.';
        else Object.assign(q, { familia, whatsapp, ...paraOrcar(q, precos) });
      });
      // Redireciona para que recarregar a página não inclua o item outra vez.
      if (p && incluir) return ir(`/p/${id}#extra`);
      if (p && erro) return telaFamilia(req, p, { erro, valores }, 400);
      if (p && respondeNaHora(p, db.loja(p.loja_id))) db.enviar(id, true);
      return ir(`/p/${id}`);
    }],
    ['POST', /^\/p\/([\w-]+)\/confirmar$/, async (req, id) => {
      const antes = existe(db.pedido(id)); const form = await formulario(req);
      let erro = antes.etapa === 'orcar' ? 'O pedido ainda não foi confirmado: a papelaria está corrigindo o orçamento. Os preços novos aparecem aqui.' : null;
      const p = db.mudar(id, ['enviado'], (q) => {
        // A papelaria pode ter mudado os preços enquanto a página estava aberta.
        if (Number(form.get('versao')) !== q.enviado_em) { erro = 'A papelaria atualizou o orçamento. Confira os preços novos.'; return false; }
        if (views.vencido(q)) return false;
        fechar(q, form);
      });
      // O pai confirmou no celular dele, e a mãe escolheu outra coisa no dela. Sem o aviso, ela sairia achando que valeu a sua.
      if (!p && ['separar', 'pronto', 'entregue'].includes(antes.etapa) && orcaveis(antes).some((i) => { const o = form.get(`opcao${antes.itens.indexOf(i)}`); return o && o !== (i.opcao ?? 'eco'); })) erro = 'Este pedido já tinha sido confirmado, com o total abaixo. A escolha que você fez agora não entrou. Para trocar, fale com a papelaria.';
      return !p && erro ? telaFamilia(req, db.pedido(id), { erro }, 409) : ir(`/p/${id}`);
    }],
    ['POST', /^\/p\/([\w-]+)\/renovar$/, (req, id) => {
      const antes = existe(db.pedido(id)); if (semResposta(db.loja(antes.loja_id))) return ir(`/p/${id}`);
      const p = renovar(id);
      if (p && respondeNaHora(p, db.loja(p.loja_id))) db.enviar(id, true);
      return ir(`/p/${id}`);
    }],
    ['POST', /^\/p\/([\w-]+)\/cancelar$/, (req, id) => { existe(db.pedido(id)); cancelar(id, 'familia'); return ir(`/p/${id}`); }],
    ['POST', /^\/p\/([\w-]+)\/apagar$/, (req, id) => {
      const p = existe(db.pedido(id));
      if (['separar', 'pronto', 'entregue'].includes(p.etapa)) return ir(`/p/${id}`);
      const loja = db.loja(p.loja_id); db.apagarPedido(id);
      if (p.origem.startsWith('#')) return ir('/listas');
      return page(views.recado({ config, titulo: 'Lista apagada', texto: 'A foto e os seus dados saíram do Tá na Lista.', volta: `/l/${loja.slug}`, rotulo: 'Mandar outra lista' }));
    }],

    /* Conta */
    ['GET', /^\/criar-conta$/, (req, _, __, url) => (lojaAtual(req) ? ir('/painel') : Date.now() > config.seasonEnd ? page(temporadaAcabou()) : page(views.criarConta({ config, v: { nome: umaLinha(url.searchParams.get('nome')).slice(0, 60), cor: url.searchParams.get('cor') } })))],
    ['POST', /^\/criar-conta$/, async (req) => {
      if (Date.now() > config.seasonEnd) return page(temporadaAcabou(), 403);
      const form = await formulario(req);
      const v = Object.fromEntries(['nome', 'whatsapp', 'endereco', 'email'].map((k) => [k, umaLinha(form.get(k)).slice(0, 160)]));
      v.cor = form.get('cor'); const de = (erro) => page(views.criarConta({ config, erro, v }), 400);
      const d = { nome: lerNome(v.nome), whatsapp: lerWhatsapp(v.whatsapp), endereco: v.endereco, email: lerEmail(v.email), senha: lerSenha(form.get('senha')) };
      if (!d.nome) return de('Escreva o nome da papelaria, com 2 a 60 letras.');
      if (!d.whatsapp) return de('Confira o WhatsApp: use o DDD e o número.');
      if (!d.email) return de('Confira o e-mail.');
      if (!d.senha) return de('A senha precisa ter pelo menos 10 caracteres.');
      limite(`conta:${ip(req)}`, 5);
      const id = db.criarLoja({ ...d, senha: await hashPassword(d.senha) });
      if (id && Object.hasOwn(views.CORES, v.cor ?? '')) db.mudarCor(id, v.cor);
      return id ? abrirSessao(id) : de('Já existe uma conta com esse e-mail. Entre com a sua senha.');
    }],
    ['GET', /^\/entrar$/, (req) => (lojaAtual(req) ? ir('/painel') : page(views.entrar({ config })))],
    ['POST', /^\/entrar$/, async (req) => {
      const form = await formulario(req); const email = umaLinha(form.get('email')).toLowerCase().slice(0, 120);
      limite(`entrar:${ip(req)}`, 20); limite(`entrar:${email}`, 20);
      const loja = db.lojaPorEmail(email);
      if (!await checkPassword((form.get('senha') ?? '').slice(0, 200), loja?.senha)) return page(views.entrar({ config, email, erro: 'E-mail ou senha incorretos.' }), 401);
      if (senhaAntiga(loja.senha)) db.reforcarSenha(loja.id, loja.senha, await hashPassword((form.get('senha') ?? '').slice(0, 200)));
      return abrirSessao(loja.id);
    }],
    ['POST', /^\/sair$/, (req) => { const loja = lojaAtual(req); const t = token(req); if (t) db.apagarToken(tokenHash(t)); return ir(loja?.montagem ? `/admin/${loja.id}` : '/', cookie('', 0)); }],
    ['GET', /^\/redefinir\/([\w-]+)$/, (req, t) => { const loja = existe(db.lojaDoToken(tokenHash(t), 'senha')); return page(views.novaSenha({ config, token: t, loja, email: temEmail(loja) ? loja.email : '' })); }],
    ['POST', /^\/redefinir\/([\w-]+)$/, async (req, t) => {
      const loja = existe(db.lojaDoToken(tokenHash(t), 'senha')); const form = await formulario(req); const senha = lerSenha(form.get('senha'));
      // Quem recebe a loja pronta confere o e-mail: foi outra pessoa que digitou, ou ninguém.
      const digitado = loja.montagem && (form.has('email') || !temEmail(loja)) ? umaLinha(form.get('email')).slice(0, 120) : undefined; const email = digitado === undefined ? undefined : lerEmail(digitado);
      const de = (erro) => page(views.novaSenha({ config, token: t, loja, email: digitado, erro }), 400);
      if (email === null) return de('Confira o e-mail.');
      if (!senha) return de('A senha precisa ter pelo menos 10 caracteres.');
      return db.trocarSenha(loja.id, await hashPassword(senha), email) ? abrirSessao(loja.id) : de('Já existe uma conta com esse e-mail. Use outro.');
    }],

    /* Papelaria */
    ['GET', /^\/painel$/, async (req) => { const loja = exigirLoja(req); const { id } = loja; await tentarConferir(db.pendingPayment(id)); const pedidos = db.pedidos(id); if (pedidos.some((p) => p.etapa === 'orcar')) { const precos = db.precos(id); for (const p of pedidos) if (p.etapa === 'orcar') precosDeHoje(p, precos); } return page(views.painel({ config, loja: deNovo(loja) ?? db.loja(id), pedidos, ...(!pedidos.length && { listas: db.listas(id).length, faltam: faltandoPreco(id).length }) })); }],
    ['GET', /^\/painel\/novidades$/, (req, _, __, url) => {
      const pedidos = db.pedidos(exigirLoja(req).id); const agora = Date.now(); const desde = Number(url.searchParams.get('desde')) || agora;
      return json({ atual: views.assinatura(pedidos), agora, novos: views.novidades(pedidos, desde, agora) });
    }],
    ['GET', /^\/painel\/itens$/, (req) => { const loja = exigirLoja(req); return page(views.itensJuntos({ config, loja, pedidos: db.pedidos(loja.id) })); }],
    ['GET', /^\/painel\/p\/([\w-]+)$/, (req, id) => {
      const { loja, p } = meuPedido(req, id);
      if (p.etapa === 'orcar') precosDeHoje(p, db.precos(loja.id));
      return telaLoja(req, loja, p);
    }],
    ['POST', /^\/painel\/p\/([\w-]+)\/enviar$/, async (req, id) => {
      const { loja } = meuPedido(req, id); const form = await formulario(req); const precos = db.precos(loja.id);
      let mudados; const p = db.mudar(id, ['orcar'], (q) => { mudados = aplicarPrecos(precosDeHoje(q, precos), form, precos); });
      if (!p) return ir(`/painel/p/${id}`);
      lembrarPrecos(loja.id, p, mudados, precos);
      if (form.get('acao') === 'salvar') return ir('/painel');
      const falta = semPreco(p).length;
      if (!orcaveis(p).length) return telaLoja(req, loja, p, 'Deixe pelo menos um item para orçar.', 400);
      if (falta) return telaLoja(req, loja, p, `Falta o preço de ${falta === 1 ? '1 item' : `${falta} itens`}. Preencha ou marque “Não tenho”.`, 400);
      return ir(db.enviar(id) ? `/painel/p/${id}` : '/plano');
    }],
    ['POST', /^\/painel\/p\/([\w-]+)\/reabrir$/, (req, id) => { meuPedido(req, id); db.mudar(id, ['enviado'], (p) => { p.etapa = 'orcar'; }); return ir(`/painel/p/${id}`); }],
    ['POST', /^\/painel\/p\/([\w-]+)\/renovar$/, (req, id) => { meuPedido(req, id); const p = renovar(id); if (p && completo(p)) db.enviar(id); return ir(`/painel/p/${id}`); }],
    /* A conversa do WhatsApp foi aberta. Quem está no balcão ao lado vê, e não avisa duas vezes. */
    ['POST', /^\/painel\/p\/([\w-]+)\/avisei$/, (req, id) => { meuPedido(req, id); return json({ salvo: Boolean(db.mudar(id, ['enviado', 'separar', 'pronto'], (p) => { if (p.etapa === 'separar' && !p.mudou_em) return false; p.avisado_em = Date.now(); })) }); }],
    /* A loja confirma pelo cliente: ele está no balcão, ou ligou. */
    ['GET', /^\/painel\/p\/([\w-]+)\/fechar$/, (req, id) => { const { loja, p } = meuPedido(req, id); return p.etapa === 'enviado' ? page(views.fecharPedido({ config, loja, p })) : ir(`/painel/p/${id}`); }],
    ['POST', /^\/painel\/p\/([\w-]+)\/fechar$/, async (req, id) => {
      const { loja } = meuPedido(req, id); const form = await formulario(req); let erro;
      const p = db.mudar(id, ['enviado'], (q) => {
        if (Number(form.get('versao')) !== q.enviado_em) erro = 'O orçamento mudou em outra tela. Confira os preços novos.';
        else if (views.vencido(q)) erro = 'Este orçamento venceu. Corrija e envie de novo antes de fechar.';
        if (erro) return false;
        fechar(q, form); q.balcao |= 2;
      });
      return !p && erro ? page(views.fecharPedido({ config, loja, p: db.pedido(id), erro }), 409) : ir(`/painel/p/${id}`);
    }],
    ['GET', /^\/painel\/p\/([\w-]+)\/papel$/, (req, id) => { const { loja, p } = meuPedido(req, id); return p.etapa === 'enviado' && !views.vencido(p) ? page(views.orcamentoImpresso({ config, loja, p, link: `${base(req)}/p/${id}` })) : ir(`/painel/p/${id}`); }],
    ['POST', /^\/painel\/p\/([\w-]+)\/separar$/, async (req, id) => {
      const { loja } = meuPedido(req, id); const form = await formulario(req); const pronto = form.get('acao') === 'pronto';
      let falta = 0;
      // Duas pessoas podem separar o mesmo pedido. A tela diz como o recebeu, e só vale o que mudou nela: o resto fica como está agora.
      const antes = form.has('antes') ? new Set(form.get('antes').split(',')) : null;
      const p = db.mudar(id, ['separar'], (q) => {
        let mexeu = false;
        q.itens.forEach((i, x) => { const feito = form.has(`sep${x}`); if (feito === Boolean(i.separado) || (antes && feito === antes.has(String(x)))) return; i.separado = feito; mexeu = true; });
        falta = orcaveis(q).filter((i) => !i.separado).length;
        if (!mexeu && !pronto) return false;
        if (pronto && !falta) Object.assign(q, { etapa: 'pronto', mudou_em: q.avisado_em ? null : q.mudou_em, avisado_em: null });
      });
      if ((req.headers.accept ?? '').includes('application/json')) { const q = db.pedido(id); return json({ salvo: q.etapa === 'separar', mudou: String(q.mudou_em ?? ''), separados: views.separados(q) }); }
      if (p && pronto && falta) return telaLoja(req, loja, p, `Falta marcar ${falta === 1 ? '1 item' : `${falta} itens`}. Se acabou na loja, toque em “Ajustar o pedido”.`, 400);
      return ir(pronto ? `/painel/p/${id}` : '/painel');
    }],
    ['GET', /^\/painel\/p\/([\w-]+)\/ajustar$/, (req, id) => { const { loja, p } = meuPedido(req, id); return ['separar', 'pronto'].includes(p.etapa) ? page(views.ajustarPedido({ config, loja, p })) : ir(`/painel/p/${id}`); }],
    ['POST', /^\/painel\/p\/([\w-]+)\/ajustar$/, async (req, id) => {
      const { loja } = meuPedido(req, id); const form = await formulario(req); const precos = db.precos(loja.id); let erro; let tentou;
      // Outra pessoa ajustou este pedido com esta tela aberta: salvar por cima desfaria a mudança dela.
      db.mudar(id, ['separar', 'pronto'], (q) => { tentou = q; erro = form.has('versao') && form.get('versao') !== String(q.mudou_em ?? '') ? 'Este pedido mudou em outra tela. Veja como ficou e faça a sua mudança de novo.' : ajustar(q, form, precos); return !erro; });
      return erro ? page(views.ajustarPedido({ config, loja, p: tentou, erro, extra: (form.get('extra') ?? '').slice(0, 2000) }), 400) : ir(`/painel/p/${id}`);
    }],
    ['POST', /^\/painel\/p\/([\w-]+)\/cancelar$/, (req, id) => { meuPedido(req, id); cancelar(id, 'loja'); return ir(`/painel/p/${id}`); }],
    /* Desfaz um toque errado: volta para a etapa que combina com o que já foi separado. */
    ['POST', /^\/painel\/p\/([\w-]+)\/voltar$/, (req, id) => {
      meuPedido(req, id);
      db.mudar(id, ['pronto', 'entregue', 'cancelado'], (p) => { Object.assign(p, { etapa: p.etapa !== 'pronto' && orcaveis(p).every((i) => i.separado) ? 'pronto' : 'separar', cancelado_em: null, cancelado_por: '' }); });
      return ir(`/painel/p/${id}`);
    }],
    ['POST', /^\/painel\/p\/([\w-]+)\/entregar$/, (req, id) => { meuPedido(req, id); db.mudar(id, ['pronto', 'separar'], (p) => { if (p.etapa === 'separar' && !fechadoNaLoja(p)) return false; p.etapa = 'entregue'; }); return ir('/painel'); }],
    ['POST', /^\/painel\/p\/([\w-]+)\/apagar$/, (req, id) => { meuPedido(req, id); db.apagarPedido(id); return ir('/painel'); }],

    ['POST', /^\/painel\/p\/([\w-]+)\/guardar$/, async (req, id) => {
      const { loja, p } = meuPedido(req, id); const [escola, turma] = lerTitulo(await formulario(req));
      if (!escola || !turma) return telaLoja(req, loja, p, 'Escreva a escola e a turma para guardar a lista.', 400);
      return ir(`/listas/${guardarListas(loja, [{ escola, turma, itens: limpar(p.itens) }])}`);
    }],

    /* Balcão: a equipe faz o pedido com o cliente na frente */
    ['GET', /^\/balcao$/, (req) => telaBalcao(exigirLoja(req))],
    ['POST', /^\/balcao\/lista$/, async (req) => {
      const loja = exigirLoja(req); const l = db.lista(loja.id, (await formulario(req)).get('lista') ?? '');
      return l ? ir(`/balcao/${db.criarPedido(loja.id, { itens: l.itens, origem: `${l.escola}, ${l.turma}`, balcao: 1 })}`) : telaBalcao(loja, { erro: 'Escolha a escola e a turma.' }, 400);
    }],
    ['POST', /^\/balcao$/, async (req) => {
      const loja = exigirLoja(req); const form = await envio(req); const { erro, id } = await receberLista(form, loja, { balcao: 1 });
      return erro ? telaBalcao(loja, { erro, texto: String(form.get('texto') ?? '').slice(0, 6000) }, 400) : ir(`/balcao/${id}`);
    }],
    ['GET', /^\/balcao\/([\w-]+)$/, (req, id) => { const { loja, p } = doBalcao(req, id); return DA_LOJA.includes(p.etapa) ? ir(`/painel/p/${id}`) : telaRascunho(loja, p); }],
    ['POST', /^\/balcao\/([\w-]+)\/apagar$/, (req, id) => { const { p } = doBalcao(req, id); if (!DA_LOJA.includes(p.etapa)) db.apagarPedido(id); return ir('/balcao'); }],
    ['POST', /^\/balcao\/([\w-]+)$/, async (req, id) => {
      const { loja } = doBalcao(req, id); const form = await formulario(req); const incluir = form.get('acao') === 'incluir';
      const valores = { familia: umaLinha(form.get('familia')).slice(0, 60), whatsapp: umaLinha(form.get('whatsapp')).slice(0, 25) };
      const familia = valores.familia ? lerNome(valores.familia) : 'Cliente do balcão'; const whatsapp = valores.whatsapp ? lerWhatsapp(valores.whatsapp) : '';
      let erro;
      const p = db.mudar(id, ['revisando'], (q) => {
        riscar(q, form);
        if (incluir) return void Object.assign(q, { familia: valores.familia, whatsapp: whatsapp ?? '' });
        if (!q.itens.some((i) => !i.tenho)) erro = 'Deixe pelo menos um item sem riscar.';
        else if (!familia) erro = 'Escreva o nome com 2 letras ou mais, ou deixe vazio.';
        else if (whatsapp === null) erro = 'Confira o WhatsApp: use o DDD e o número, ou deixe vazio.';
        else Object.assign(q, { familia, whatsapp, ...paraOrcar(q, db.precos(loja.id)) });
      });
      if (p && incluir) return ir(`/balcao/${id}#extra`);
      if (p && erro) return telaRascunho(loja, p, { erro, valores }, 400);
      // Com todos os preços, as duas opções já aparecem. Sem eles, ou com o teste usado, a loja cai na tela de preços.
      if (p && completo(p)) db.enviar(id);
      return ir(`/painel/p/${id}`);
    }],

    /* Listas das escolas */
    ['GET', /^\/listas$/, (req, _, __, url) => telaListas(exigirLoja(req), { precosSalvos: url.searchParams.has('precos'), v: { escola: umaLinha(url.searchParams.get('escola')).slice(0, 80) } })],
    ['POST', /^\/listas$/, async (req) => {
      const loja = exigirLoja(req); const form = await formulario(req, 1_000_000); const varias = form.get('varias');
      const [escola, turma] = lerTitulo(form); const texto = (form.get('itens') ?? '').slice(0, 6000);
      const { listas: novas, erros } = varias === null ? lerListas(`# ${escola.replace(/[#|]/g, ' ')} | ${turma.replace(/[#|]/g, ' ')}\n${texto.replace(/^\s*#/gm, '')}`) : lerListas(varias.slice(0, 280_000));
      if (!novas.length && !erros.length) erros.push('Cole pelo menos uma lista.');
      const ultima = novas.length ? guardarListas(loja, novas) : null;
      if (erros.length) return telaListas(loja, { erros, v: varias === null ? { escola, turma, itens: texto } : {}, salvas: novas.length }, 400);
      return ir(varias === null ? `/listas/${ultima}` : '/listas');
    }],
    ['POST', /^\/listas\/na-hora$/, async (req) => { const loja = exigirLoja(req); const form = await formulario(req); db.responderNaHora(loja.id, form.has('na_hora')); return ir(form.has('inicio') ? '/painel' : '/listas'); }],
    ['POST', /^\/listas\/foto$/, async (req) => {
      const loja = exigirLoja(req); limite(`foto:${loja.id}`, 200); const form = await envio(req);
      const [escola, turma] = ['escola', 'turma'].map((k) => umaLinha(String(form.get(k) ?? '')).replace(/[|#\s]+/g, ' ').trim().slice(0, 80));
      const itens = String(form.get('itens') ?? '').slice(0, 6000); const temFoto = form.getAll('fotos').some((f) => f.size);
      const de = (erro) => telaListas(loja, { erros: [erro], v: { escola, turma, itens } }, 400);
      if (!escola || !turma) return de('Escreva a escola e a turma.');
      if (db.listas(loja.id).length >= MAX_LISTAS) return de('Listas demais. Apague as antigas.');
      if (itens.trim() && temFoto) return de('Mande a foto ou digite os itens. Os dois juntos, não.');
      if (itens.trim()) {
        const digitados = lerTexto(itens).slice(0, MAX_ITENS);
        return digitados.length ? ir(`/listas/${guardarListas(loja, [{ escola, turma, itens: limpar(digitados) }])}`) : de('Não achamos nenhum item. Escreva um por linha.');
      }
      const { erro, arquivos } = await receberFotos(form, loja);
      if (erro) return de(erro);
      lerNaFila(db.criarPedido(loja.id, { arquivos, origem: `#${escola}|${turma}` }), loja.id);
      // A escola já fica escrita: em geral a próxima turma é da mesma.
      return ir(`/listas?escola=${encodeURIComponent(escola)}`);
    }],
    ['GET', /^\/listas\/novidades$/, (req) => json({ atual: views.assinaturaDeLeituras(db.leiturasDeLista(exigirLoja(req).id)) })],
    ['GET', /^\/listas\/precos$/, (req, _, __, url) => { const loja = exigirLoja(req); return page(views.precosQueFaltam({ config, loja, salvo: url.searchParams.has('salvo'), confira: Number(url.searchParams.get('confira')) || 0, faltam: faltandoPreco(loja.id) })); }],
    ['POST', /^\/listas\/precos$/, async (req) => {
      const loja = exigirLoja(req); const form = await formulario(req);
      db.guardarPrecos(loja.id, faltandoPreco(loja.id).map(({ codigo, nome }) => [codigo, { nome, eco: lerPreco(form, `eco:${codigo}`), comp: lerPreco(form, `comp:${codigo}`), falta: form.has(`falta:${codigo}`) }]).filter(([, v]) => v.eco !== null || v.comp !== null || v.falta));
      return ir(faltandoPreco(loja.id).length ? `/listas/precos?salvo${naoLidos(form) ? `&confira=${naoLidos(form)}` : ''}` : '/listas?precos');
    }],
    ['GET', /^\/listas\/([\w-]+)$/, (req, id, _, url) => telaLista(req, exigirLoja(req), id, { salvo: url.searchParams.has('salvo'), copiada: url.searchParams.has('copiada') })],
    // A lista do 5º ano quase sempre é a do 4º com duas ou três mudanças.
    ['POST', /^\/listas\/([\w-]+)\/copiar$/, async (req, id) => {
      const loja = exigirLoja(req); const l = existe(db.lista(loja.id, id)); const [escola, turma] = lerTitulo(await formulario(req)).map((s) => s.replace(/[|#\s]+/g, ' ').trim());
      const de = (erroDaCopia) => telaLista(req, loja, id, { erroDaCopia, v: { escola, turma } }, 400);
      if (!escola || !turma) return de('Escreva a escola e a turma nova.');
      const igual = normal(`${escola}|${turma}`);
      if (db.listas(loja.id).some((o) => normal(`${o.escola}|${o.turma}`) === igual)) return de(`${turma}, ${escola} já tem lista. Escolha outra turma ou apague a lista antiga.`);
      return ir(`/listas/${guardarListas(loja, [{ escola, turma, itens: limpar(l.itens) }])}?copiada`);
    }],
    ['POST', /^\/listas\/([\w-]+)$/, async (req, id) => {
      const loja = exigirLoja(req); const form = await formulario(req); const precos = db.precos(loja.id); const l = existe(db.lista(loja.id, id));
      // Os campos vão por posição. Se a lista mudou em outra tela, salvar por cima trocaria um item pelo outro.
      if (form.has('antes') && form.get('antes') !== views.versaoDaLista(l)) return telaLista(req, loja, id, { mudou: true }, 409);
      l.itens = precificar(l.itens, precos); lembrarPrecos(loja.id, l, aplicarPrecos(l, form, precos), precos);
      l.itens = [...l.itens.filter((i) => !i.falta), ...lerTexto((form.get('extra') ?? '').slice(0, 2000))].slice(0, MAX_ITENS);
      if (!l.itens.length) db.apagarLista(loja.id, id); else db.mudarLista(loja.id, id, limpar(l.itens));
      return ir(l.itens.length ? `/listas/${id}?salvo` : '/listas');
    }],
    ['POST', /^\/listas\/([\w-]+)\/apagar$/, (req, id) => { db.apagarLista(exigirLoja(req).id, id); return ir('/listas'); }],

    ['GET', /^\/precos$/, (req, _, __, url) => { const loja = exigirLoja(req); return page(views.tabelaDePrecos({ config, loja, precos: db.precos(loja.id), nasListas: codigosDasListas(loja.id), salvo: url.searchParams.has('salvo'), confira: Number(url.searchParams.get('confira')) || 0, ...(url.searchParams.has('salvo') && { listas: db.listas(loja.id).length, faltam: faltandoPreco(loja.id).length }) })); }],
    ['POST', /^\/precos$/, async (req) => {
      const loja = exigirLoja(req); const form = await formulario(req); const precos = db.precos(loja.id);
      db.guardarPrecos(loja.id, Object.entries(precos).filter(([c]) => form.has(`eco:${c}`))
        .map(([c, v]) => [c, { nome: v.nome, eco: lerPreco(form, `eco:${c}`, v.eco), comp: lerPreco(form, `comp:${c}`, v.comp), falta: form.has(`falta:${c}`) }])
        .filter(([c, v]) => v.eco !== precos[c].eco || v.comp !== precos[c].comp || v.falta !== precos[c].falta));
      return ir(`/precos?salvo${naoLidos(form) ? `&confira=${naoLidos(form)}` : ''}`);
    }],
    ['GET', /^\/precos\/marcas$/, (req) => { const loja = exigirLoja(req); return page(views.marcas({ config, loja, precos: db.precos(loja.id) })); }],
    ['POST', /^\/precos\/marcas$/, async (req) => {
      const loja = exigirLoja(req); const form = await formulario(req, 1_000_000); const precos = db.precos(loja.id); const ler = (o, c) => umaLinha(form.get(`marca_${o}:${c}`)).slice(0, 40);
      db.guardarPrecos(loja.id, Object.entries(precos).filter(([c]) => form.has(`marca_eco:${c}`) || form.has(`marca_comp:${c}`))
        .map(([c, { nome, eco, comp }]) => [c, { nome, eco, comp, marcas: { eco: ler('eco', c), comp: ler('comp', c) } }]));
      return ir('/precos?salvo');
    }],
    ['POST', /^\/precos\/colar$/, async (req) => {
      const loja = exigirLoja(req); const form = await formulario(req, 4_000_000); const colado = form.get('colado') ?? ''; const precos = db.precos(loja.id);
      const coluna = (c) => (/^\d{1,2}$/.test(form.get(c) ?? '') ? Number(form.get(c)) : -1);
      const lido = lerPlanilha(colado, form.has('col_nome') ? { nome: coluna('col_nome'), eco: coluna('col_eco'), comp: coluna('col_comp') } : null);
      if (!lido.simples) {
        if (lido.demais) throw new HttpError(400, 'Tabela grande demais', `Cole até ${MAX_LINHAS.toLocaleString('pt-BR')} linhas de cada vez. Se der, só as de papelaria.`);
        const nasListas = codigosDasListas(loja.id);
        lido.grupos.sort((x, y) => nasListas.has(y.codigo) - nasListas.has(x.codigo));
        const lidos = new Set(lido.grupos.map((g) => g.codigo));
        const faltam = procurarNaPlanilha(faltandoPreco(loja.id).filter((i) => !lidos.has(i.codigo)).slice(0, 300), [...lido.outros, ...lido.grupos.flatMap((g) => g.de)]);
        const usadas = new Set(faltam.flatMap((i) => i.de.map((d) => d.nome))); lido.outros = lido.outros.filter((o) => !usadas.has(o.nome));
        if (form.get('acao') !== 'guardar') return page(views.conferirTabela({ config, loja, lido, faltam, colado, precos, nasListas }));
        const novos = [...faltam, ...lido.grupos].filter((g) => !form.has(`fora:${g.codigo}`)).map((g) => {
          const [antes, eco, comp] = [precos[g.codigo], lerPreco(form, `eco:${g.codigo}`, precos[g.codigo]?.eco ?? null), lerPreco(form, `comp:${g.codigo}`, precos[g.codigo]?.comp ?? null)];
          // Marca que a planilha não diz: a que a loja escreveu continua valendo se o preço é o mesmo.
          const marcaDo = (o, valor) => g.marcas[o] || (antes?.[o] === valor ? antes?.marcas?.[o] : '') || '';
          return [g.codigo, { nome: antes?.nome ?? g.nome, eco, comp, marcas: { eco: marcaDo('eco', eco), comp: marcaDo('comp', comp) } }];
        });
        if (form.has('outros')) for (const o of lido.outros) { const c = codigoPara(o.nome, precos); novos.push([c, { nome: precos[c]?.nome ?? nomeDoCodigo(c, o.nome), eco: o.eco, comp: o.comp }]); }
        if (Object.keys(precos).length + novos.length > 3000) throw new HttpError(400, 'Produtos demais', 'Volte e desmarque “Guardar estes também”. A tabela comporta até 3.000 produtos.');
        db.guardarPrecos(loja.id, novos.filter(([, v]) => v.eco !== null || v.comp !== null));
        return ir('/precos?salvo');
      }
      const { linhas, erros } = lido;
      if (Object.keys(precos).length + linhas.length > 3000) throw new HttpError(400, 'Tabela grande demais', 'Cole até 3.000 produtos, só os de material escolar.');
      db.guardarPrecos(loja.id, linhas.map(({ nome, eco, comp }) => { const c = codigoDaTabela(nome, precos); return [c, { nome: precos[c]?.nome ?? nomeDoCodigo(c, nome), eco, comp }]; }));
      return erros.length || !linhas.length ? page(views.tabelaDePrecos({ config, loja, precos: db.precos(loja.id), nasListas: codigosDasListas(loja.id), erros: erros.length ? erros : ['Nenhum preço encontrado.'], colado: erros.join('\n') }), 400) : ir('/precos?salvo');
    }],
    ['GET', /^\/divulgar$/, (req) => { const loja = exigirLoja(req); return page(views.divulgar({ config, loja, link: `${base(req)}/l/${loja.slug}` })); }],
    ['GET', /^\/divulgar\/cartaz$/, (req) => { const loja = exigirLoja(req); return page(views.cartaz({ config, loja, link: `${base(req)}/l/${loja.slug}` })); }],
    ['GET', /^\/divulgar\/qr\.svg$/, (req) => { const loja = exigirLoja(req); return { status: 200, type: 'image/svg+xml', body: renderSVG(`${base(req)}/l/${loja.slug}`, { ecc: 'M', border: 2 }) }; }],
    ['GET', /^\/loja$/, (req, _, __, url) => page(views.minhaLoja({ config, loja: exigirLoja(req), salvo: url.searchParams.has('salvo') }))],
    ['POST', /^\/loja$/, async (req) => {
      const loja = exigirLoja(req); const form = await formulario(req);
      const [nome, whatsapp, endereco] = [lerNome(form.get('nome')), lerWhatsapp(form.get('whatsapp')), umaLinha(form.get('endereco')).slice(0, 160)];
      if (!nome || !whatsapp) return page(views.minhaLoja({ config, loja, erro: nome ? 'Confira o WhatsApp: use o DDD e o número.' : 'Escreva o nome da papelaria, com 2 a 60 letras.' }), 400);
      db.mudarLoja(loja.id, { nome, whatsapp, endereco, horario: umaLinha(form.get('horario')).slice(0, 120) });
      return ir('/loja?salvo');
    }],
    ['POST', /^\/loja\/aparencia$/, async (req) => {
      const loja = exigirLoja(req); limite(`aparencia:${loja.id}`, 60); const form = await envio(req);
      const de = (erro) => page(views.minhaLoja({ config, loja, erro }), 400);
      const cor = form.get('cor'); const f = form.get('logo');
      if (!Object.hasOwn(views.CORES, cor)) return de('Escolha uma das cores.');
      if (f instanceof File && f.size) {
        const bytes = Buffer.from(await f.arrayBuffer()); const tipo = tipoDeArquivo(bytes);
        if (!tipo?.startsWith('image/')) return de('Use uma imagem JPG, PNG ou WebP para o logotipo.');
        if (bytes.length > MAX_LOGO) return de('O logotipo pode ter até 1 MB. Use uma imagem menor.');
        db.mudarLogo(loja.id, { tipo, bytes });
      } else if (form.has('sem_logo')) db.mudarLogo(loja.id, null);
      db.mudarCor(loja.id, cor);
      return ir('/loja?salvo');
    }],
    /* Quem se cadastrou sozinho pede o cadastro das listas, e deixa a gente entrar até encerrar. */
    ['POST', /^\/loja\/ajuda$/, async (req) => {
      const loja = exigirLoja(req); const pedir = (await formulario(req)).get('acao') === 'pedir';
      if (loja.montagem && !loja.visita) return ir('/painel');
      if (pedir) db.pedirAjuda(loja.id); else db.encerrarAjuda(loja.id);
      return ir(pedir ? '/listas#ajuda' : loja.visita ? `/admin/${loja.id}` : '/loja?salvo');
    }],
    ['POST', /^\/loja\/senha$/, async (req) => {
      const loja = exigirLoja(req); limite(`senha:${loja.id}`, 10); const form = await formulario(req); const nova = lerSenha(form.get('nova'));
      const de = (erro, status = 400) => page(views.minhaLoja({ config, loja, erro }), status);
      if (loja.montagem) return ir('/loja');
      if (!nova) return de('A senha nova precisa ter pelo menos 10 caracteres.');
      if (!await checkPassword((form.get('atual') ?? '').slice(0, 200), loja.senha)) return de('A senha atual não confere. Nada mudou.', 401);
      db.trocarSenha(loja.id, await hashPassword(nova));
      return abrirSessao(loja.id, 30, '/loja?salvo');
    }],
    ['POST', /^\/loja\/apagar$/, async (req) => {
      const loja = exigirLoja(req); limite(`apagar:${loja.id}`, 10);
      if (!await checkPassword(((await formulario(req)).get('senha') ?? '').slice(0, 200), loja.senha)) return page(views.minhaLoja({ config, loja, erro: 'Senha incorreta. A conta não foi apagada.' }), 401);
      db.apagarLoja(loja.id);
      return page(views.recado({ config, titulo: 'Conta apagada', texto: 'Os preços, os pedidos e as fotos foram removidos.' }), 200, cookie('', 0));
    }],

    /* Plano */
    ['GET', /^\/plano$/, async (req) => { const loja = exigirLoja(req); const { id } = loja; await tentarConferir(db.pendingPayment(id)); const payment = db.pendingPayment(id); return page(views.plano({ config, loja: deNovo(loja) ?? db.loja(id), payment, link: payment && `${base(req)}/pagar/${payment.id}`, podePagar: podePagar() })); }],
    ['GET', /^\/plano\/status$/, async (req) => { const { id } = exigirLoja(req); await tentarConferir(db.pendingPayment(id)); return json({ etapa: db.pendingPayment(id) ? 'PENDING' : 'FIM' }); }],
    ['POST', /^\/plano\/pagar$/, async (req) => {
      const loja = exigirLoja(req); limite(`pagar:${loja.id}`, 10);
      try { if (podePagar() && !pago(loja)) await garantirCobranca(loja.id); } catch (err) {
        log.error(`Criação da cobrança falhou: ${err.message}`);
        return page(views.plano({ config, loja, podePagar: podePagar(), erro: 'Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos.' }), 502);
      }
      return ir('/plano');
    }],
    // Endereço curto, para o QR Code caber bem na tela e a pessoa pagar no próprio celular.
    ['GET', /^\/pagar\/(cs_\w+)$/, (_, id) => {
      const pg = existe(db.payment(id));
      if (pg.status !== 'PENDING' || pg.expires_at < Date.now()) return page(views.recado({ config, titulo: pg.status === 'PAID' ? 'Já está pago' : 'Este link venceu', texto: pg.status === 'PAID' ? 'O plano da papelaria está ativo.' : 'Abra o Plano na sua conta e gere outro.' }));
      return ir(pg.br_code);
    }],
    ['GET', /^\/pago$/, () => page(views.recado({ config, titulo: 'Obrigado', texto: 'O plano fica ativo assim que a Stripe confirmar o pagamento, em geral em segundos. Pode fechar esta página.' }))],
    ['POST', /^\/webhooks\/stripe$/, async (req) => {
      const raw = (await corpo(req, 500_000)).toString('utf8');
      if (!isStripeAuthentic({ raw, headers: req.headers, secret: config.stripeWebhookSecret })) return { status: 401, type: 'text/plain', body: 'nao autorizado' };
      let evento; try { evento = JSON.parse(raw); } catch { return { status: 400, type: 'text/plain', body: 'json invalido' }; }
      const pg = evento?.type === 'checkout.session.completed' && db.payment(String(evento.data?.object?.id ?? ''));
      if (pg && pg.status !== 'PAID') { ultimaConsulta.delete(pg.id); await conferirPagamento(pg); }
      return json({ ok: true });
    }],
    ['POST', /^\/webhooks\/abacatepay$/, async (req, _, __, url) => {
      const raw = (await corpo(req, 200_000)).toString('utf8');
      if (!isWebhookAuthentic({ raw, headers: req.headers, urlSecret: url.searchParams.get('webhookSecret'), secret: config.webhookSecret })) return { status: 401, type: 'text/plain', body: 'nao autorizado' };
      let evento; try { evento = JSON.parse(raw); } catch { return { status: 400, type: 'text/plain', body: 'json invalido' }; }
      // O aviso só dispara a consulta: quem confirma o pagamento é a API.
      const pg = evento?.event === 'transparent.completed' && db.payment(String(evento.data?.transparent?.id ?? ''));
      if (pg && pg.status !== 'PAID') { ultimaConsulta.delete(pg.id); await conferirPagamento(pg); }
      return json({ ok: true });
    }],

    /* Administração: quem vende o pacote e monta as lojas */
    ['GET', /^\/admin$/, (req) => { exigirAdmin(req); return telaAdmin(); }],
    ['GET', /^\/admin\/copia$/, (req) => { exigirAdmin(req); return { status: 200, type: 'application/octet-stream', body: db.copia(), headers: { 'content-disposition': `attachment; filename="ta-na-lista-${new Date().toISOString().slice(0, 10)}.db"` } }; }],
    ['POST', /^\/admin\/nova$/, async (req) => {
      exigirAdmin(req); const form = await formulario(req);
      const v = Object.fromEntries(['nome', 'whatsapp', 'endereco', 'email'].map((k) => [k, umaLinha(form.get(k)).slice(0, 160)]));
      const d = { nome: lerNome(v.nome), whatsapp: lerWhatsapp(v.whatsapp), endereco: v.endereco, email: v.email ? lerEmail(v.email) : undefined };
      const de = (erro) => telaAdmin({ erro, v }, 400);
      if (!d.nome || !d.whatsapp || d.email === null) return de(`Confira ${!d.nome ? 'o nome' : !d.whatsapp ? 'o WhatsApp' : 'o e-mail'} da papelaria.`);
      // Ninguém conhece esta senha: a papelaria cria a dela pelo link.
      const id = db.criarLoja({ ...d, senha: await hashPassword(newToken()), montagem: 1 });
      return id ? ir(`/admin/${id}`) : de('Já existe uma conta com esse e-mail.');
    }],
    ['GET', /^\/admin\/listas$/, (req) => { exigirAdmin(req); return page(views.acervo({ config, listas: db.acervo() })); }],
    ['POST', /^\/admin\/listas$/, async (req) => {
      exigirAdmin(req); const varias = ((await formulario(req, 1_000_000)).get('varias') ?? '').slice(0, 280_000); const { listas: novas, erros } = lerListas(varias);
      if (!novas.length && !erros.length) erros.push('Cole pelo menos uma lista.');
      if (db.acervo().length + novas.length > MAX_ACERVO) throw new HttpError(400, 'Listas demais', `Você pode guardar até ${MAX_ACERVO.toLocaleString('pt-BR')} listas. Tire as antigas.`);
      db.guardarNoAcervo(novas);
      return erros.length ? page(views.acervo({ config, listas: db.acervo(), erros, salvas: novas.length }), 400) : ir('/admin/listas');
    }],
    ['POST', /^\/admin\/listas\/tirar$/, async (req) => { exigirAdmin(req); db.tirarDoAcervo((await formulario(req)).get('escola') ?? ''); return ir('/admin/listas'); }],
    ['GET', /^\/admin\/([\w-]+)$/, (req, id, _, url) => {
      exigirAdmin(req); const loja = existe(db.lojas().find((l) => l.id === id));
      const jaTem = new Set(db.listas(id).map(nomeDaLista));
      return page(views.adminLoja({ config, loja, faltam: faltandoPreco(id).length, acervo: loja.montagem || loja.ajuda ? db.acervo().map((l) => ({ ...l, jaTem: jaTem.has(nomeDaLista(l)) })) : [], link: `${base(req)}/l/${loja.slug}`, trazidas: Number(url.searchParams.get('trazidas')) || 0, podeLiberar: Date.now() < config.seasonEnd }));
    }],
    // Só as turmas que a loja ainda não tem: trazer não passa por cima do que já foi conferido ali.
    ['POST', /^\/admin\/([\w-]+)\/listas$/, async (req, id) => {
      const loja = lojaEmMontagem(req, id, true); const escolas = new Set((await formulario(req)).getAll('escola')); const jaTem = new Set(db.listas(id).map(nomeDaLista));
      const novas = db.acervo().filter((l) => escolas.has(l.escola) && !jaTem.has(nomeDaLista(l)));
      if (novas.length) guardarListas(loja, novas);
      return ir(`/admin/${id}${novas.length ? `?trazidas=${novas.length}` : ''}`);
    }],
    ['POST', /^\/admin\/([\w-]+)\/montar$/, async (req, id) => {
      const loja = lojaEmMontagem(req, id, true); const para = (await formulario(req)).get('para');
      return abrirSessao(id, 1, ['/painel', '/listas/precos', '/listas#na-hora', '/precos', '/loja', '/divulgar', '/plano'].includes(para) ? para : '/listas', loja.montagem ? 'sessao' : 'ajuda');
    }],
    ['POST', /^\/admin\/([\w-]+)\/terminei$/, (req, id) => { exigirAdmin(req); existe(db.loja(id)); db.encerrarAjuda(id); return ir(`/admin/${id}`); }],
    ['POST', /^\/admin\/([\w-]+)\/apagar$/, (req, id) => {
      const loja = lojaEmMontagem(req, id);
      if (pago(loja)) throw new HttpError(403, 'Esta loja tem plano ativo', 'Para apagar, volte antes o plano para o teste.');
      db.apagarLoja(id); return ir('/admin');
    }],
    ['POST', /^\/admin\/([\w-]+)\/plano$/, async (req, id) => {
      exigirAdmin(req); const loja = existe(db.loja(id)); const acao = (await formulario(req)).get('acao');
      if (acao === 'liberar' && !pago(loja) && Date.now() < config.seasonEnd) db.liberarPlano(id, config.seasonEnd);
      if (acao === 'tirar') db.tirarPlano(id);
      return ir(`/admin/${id}`);
    }],
    ['POST', /^\/admin\/([\w-]+)\/redefinir$/, (req, id) => {
      exigirAdmin(req); const loja = existe(db.loja(id)); const t = newToken(); const dias = loja.montagem ? 3 : 1;
      db.addToken(tokenHash(t), id, 'senha', dias * 24 * HORA);
      return page(views.linkDeSenha({ config, loja, link: `${base(req)}/redefinir/${t}`, dias }));
    }],
  ];

  async function atender(req) {
    let url; try { url = new URL(req.url, 'http://interno'); } catch { throw new HttpError(400, 'Endereço inválido', 'Confira o link e tente de novo.'); }
    const metodo = req.method === 'HEAD' ? 'GET' : req.method;
    if (metodo === 'GET' && Object.hasOwn(ASSETS, url.pathname)) {
      const { type, body, menor, marca } = ASSETS[url.pathname]; const compacto = menor && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
      const headers = { etag: marca, ...(menor && { vary: 'accept-encoding' }), 'cache-control': /^\/(fonts|pdf)\//.test(url.pathname) ? 'public, max-age=604800' : 'public, max-age=300' };
      // O aparelho já tem este arquivo: responde só que nada mudou.
      if ((req.headers['if-none-match'] ?? '').split(/\s*,\s*/).includes(marca)) return { status: 304, headers };
      return { status: 200, type, body: compacto ? menor : body, headers: { ...headers, ...(compacto && { 'content-encoding': 'gzip' }) } };
    }
    // Formulários só podem vir das nossas páginas.
    const origem = req.headers['sec-fetch-site'];
    if (metodo === 'POST' && !url.pathname.startsWith('/webhooks/') && origem && origem !== 'same-origin' && origem !== 'none') throw new HttpError(403, 'Pedido recusado', 'Abra a página do Tá na Lista e tente de novo.');
    for (const [m, re, fn] of rotas) {
      const achou = m === metodo && re.exec(url.pathname);
      if (achou) return fn(req, achou[1], achou[2], url);
    }
    throw naoAchei();
  }

  const server = http.createServer(async (req, res) => {
    let out;
    try { out = await atender(req); } catch (err) {
      if (!(err instanceof HttpError)) log.error(err);
      const e = err instanceof HttpError ? err : new HttpError(500, 'Algo deu errado aqui', 'Tente de novo em um minuto. Se você já pagou, seu pagamento continua valendo.');
      out = e.destino ? ir(e.destino) : page(views.recado({ config, titulo: e.titulo, texto: e.texto, volta: null }), e.status, e.headers);
    }
    if (res.destroyed) return;
    if (out.type) res.setHeader('content-type', out.type);
    // O painel da temporada tem centenas de pedidos: comprimido, abre rápido no 3G.
    if (typeof out.body === 'string' && out.body.length > 1000) {
      res.setHeader('vary', 'accept-encoding');
      if (/\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { out.body = gzipSync(out.body); res.setHeader('content-encoding', 'gzip'); }
    }
    res.writeHead(out.status, { ...SEGURANCA, ...out.headers });
    res.end(req.method === 'HEAD' ? undefined : out.body);
  });
  server.requestTimeout = 120_000; // foto em internet lenta

  const relogio = setInterval(() => {
    limitador.limpar(); db.purge();
    for (const [id, t] of ultimaConsulta) if (t < Date.now() - HORA) ultimaConsulta.delete(id);
  }, HORA);
  relogio.unref();
  db.purge();
  server.on('close', () => clearInterval(relogio));
  return { server, fila };
}
