import { centavos, itemDoCatalogo, lerResposta, lerTexto, orcaveis, pedidoDeLeitura, precificar, preco, reais, semPreco, semSimbolo, tabelaInicial, total } from './logica.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (q, um, muitos) => `${q} ${q === 1 ? um : muitos}`;
const CHAVE = 'ta-na-lista-1';
const LOJA = 'Papelaria Girassol';
const EXEMPLO = `2 cadernos universitários 96 folhas
1 caderno de desenho grande
1 caixa de lápis de cor 24 cores
4 lápis preto nº 2
2 borrachas brancas
1 apontador com depósito
1 tesoura sem ponta
2 colas em bastão
500 folhas de papel sulfite A4
1 pasta com aba elástico
5 folhas de EVA
1 atlas geográfico
4 rolos de papel higiênico`;

const ESCOLAS = [
  ['Colégio Exemplo', '3º ano', '2 cadernos universitários 96 folhas\n1 caderno de desenho grande\n1 lápis de cor 24 cores\n4 lápis preto\n2 borrachas\n1 tesoura sem ponta\n2 colas em bastão'],
  ['Colégio Exemplo', '4º ano', '3 cadernos universitários 96 folhas\n1 estojo\n1 agenda\n6 lápis preto\n1 régua 30 cm\n1 tinta guache'],
  ['Escola Modelo', '1º ano', '1 caderno de desenho grande\n1 giz de cera 12 cores\n2 massinhas de modelar\n1 mochila\n1 cola branca'],
];

let S;
let foto = null; // só na memória desta aba
let lendo = null;
let erro = '';

function inicial() {
  const precos = tabelaInicial();
  const pedido = (id, familia, etapa, lista, extra = {}) => ({ id, familia, etapa, itens: precificar(lerTexto(lista), precos), escolha: {}, ...extra });
  return {
    lado: 'familia', tela: 'pedidos', aberto: null, meu: null, digitando: false, texto: '', busca: '', precos, seq: 4,
    pedidos: [
      pedido(1, 'Juliana', 'orcar', '3 cadernos brochurão\n1 estojo\n2 canetas azuis\n1 marca-texto\n1 régua 30 cm\n1 minidicionário\n1 flauta doce\n1 cola branca'),
      pedido(2, 'Marcos', 'enviado', '1 agenda\n1 caderno 10 matérias\n1 lapiseira\n1 grafite 0.7\n1 calculadora\n1 compasso'),
      pedido(3, 'Renata', 'separar', '1 mochila\n2 massinhas de modelar\n1 giz de cera 12 cores\n1 tinta guache\n1 pincel\n3 cartolinas', { padrao: 'eco', separados: [0, 2] }),
    ],
  };
}
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch { /* sem armazenamento, a demonstração segue na memória */ } };
const pedido = (id) => S.pedidos.find((p) => p.id === id);
const meu = () => pedido(S.meu);
const escolhido = (p) => (i) => p.escolha[p.itens.indexOf(i)] ?? p.padrao ?? 'eco';
const relogio = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? n(s, 'segundo', 'segundos') : `${Math.floor(s / 60)} min ${s % 60} s`; };
const topo = (titulo, texto = '') => `<div class="topo"><h2 tabindex="-1">${titulo}</h2>${texto && `<p>${texto}</p>`}</div>`;

/* ---------- Família ---------- */
function familia() {
  const p = meu();
  if (lendo) return `${topo('Lendo a sua lista', 'Uma lista cheia pode levar até um minuto.')}<div class="gira" aria-hidden="true"></div><button type="button" class="sobre vazado" data-a="cancelar">Cancelar</button>`;
  if (!p) return S.digitando ? digitar() : comeco();
  return { revisando, orcar: esperando, enviado: orcamento, separar: separando, pronto }[p.etapa](p);
}
const avisoErro = () => (erro ? `<p class="aviso" role="alert" style="color:var(--ink)">${esc(erro)}</p>` : '');

const comeco = () => `<p class="topo quem">${LOJA}</p>${topo('Escolha a escola e receba o orçamento na hora')}
<div class="folha"><label class="nome" for="escola" style="margin-top:0">Escola e turma</label><select id="escola">${ESCOLAS.map(([e, a], x) => `<option value="${x}">${a}, ${e}</option>`).join('')}</select><div class="acoes"><button type="button" class="cheio" data-a="escola">Abrir a lista</button></div></div>
<h3 style="margin:26px 0 12px;color:#fff">Não achou a sua? Mande para a gente</h3><div class="acoes" style="margin-top:0"><label class="arquivo sobre">Mandar foto da lista<input type="file" id="foto" accept="image/jpeg,image/png,image/webp"></label><button type="button" class="sobre vazado" data-a="digitar">Digitar a lista</button></div>${avisoErro()}
<div class="acoes" style="margin-top:26px"><button type="button" class="fino" style="color:#fff" data-a="exemplo">Testar com esta lista</button></div>
<div class="caderno"><b>Material, 4º ano</b><br>${EXEMPLO.split('\n').map(esc).join('<br>')}</div>`;

const digitar = () => `${topo('Digite ou cole a lista')}<div class="folha"><label class="nome" for="texto" style="margin-top:0">Um item por linha</label><textarea id="texto" maxlength="6000">${esc(S.texto)}</textarea>${avisoErro()}<div class="acoes"><button type="button" data-a="ler-texto">Continuar</button><button type="button" class="fino" data-a="inicio">Voltar</button></div></div>`;

const revisando = (p) => `${topo('Confira e marque o que já tem em casa', `${p.origem ? `${esc(p.origem)}. ` : ''}Encontramos ${n(p.itens.length, 'item', 'itens')}. O que você marcar fica fora do orçamento.`)}
<div class="folha"><ul>${p.itens.map((i, x) => `<li class="item ${i.tenho ? 'tenho' : ''}"><input type="checkbox" id="t${x}" data-tenho="${x}" ${i.tenho ? 'checked' : ''}><label for="t${x}">${esc(i.nome)}<small>${i.tenho ? 'Já tenho em casa' : `Na lista: ${esc(i.linha)}`}</small></label>
<div class="qtd"><button type="button" class="claro" data-a="menos" data-x="${x}" aria-label="Diminuir ${esc(i.nome)}">−</button><output>${i.qtd}</output><button type="button" class="claro" data-a="mais" data-x="${x}" aria-label="Aumentar ${esc(i.nome)}">+</button></div>
${i.coletivo ? '<p class="alerta">Parece item de uso coletivo. Pela lei, escola particular não pode exigir da família. Vale perguntar à escola antes de comprar.</p>' : ''}</li>`).join('')}</ul></div>
<div class="folha"><label class="nome" for="extra" style="margin-top:0">Faltou algum item?</label><div style="display:flex;gap:8px"><input type="text" id="extra" maxlength="120" autocomplete="off"><button type="button" class="claro" data-a="somar-item">Incluir</button></div>
<label class="nome" for="nome">Seu nome</label><input type="text" id="nome" maxlength="60" autocomplete="off" value="${esc(p.familia)}">${avisoErro()}
<div class="acoes"><button type="button" class="cheio" data-a="pedir">Pedir orçamento de ${n(orcaveis(p).length, 'item', 'itens')}</button><button type="button" class="fino" data-a="inicio">Começar de novo</button></div></div>`;

const esperando = (p) => `${topo(`Recebemos, ${esc(p.familia)}`, `A ${LOJA} está conferindo os preços. O orçamento aparece aqui.`)}<div class="folha"><h3>${n(orcaveis(p).length, 'item pedido', 'itens pedidos')}</h3><p class="nota" style="margin-top:6px">${orcaveis(p).map((i) => esc(i.nome)).join(', ')}.</p><div class="acoes"><button type="button" data-a="ver-loja">Montar o orçamento na papelaria</button></div></div>`;

function orcamento(p) {
  const de = escolhido(p); const itens = orcaveis(p); const falta = p.itens.filter((i) => i.falta && !i.tenho);
  const todos = (o) => itens.every((i) => de(i) === o);
  return `${topo('Seu orçamento ficou pronto', 'Escolha uma opção. Se quiser, troque item por item.')}
<div class="folha"><div class="duas">${[['eco', 'Econômico'], ['comp', 'Completo']].map(([o, t]) => `<button type="button" class="opcao" data-a="padrao" data-o="${o}" aria-pressed="${todos(o)}">${t}<strong>${reais(total(p, o))}</strong></button>`).join('')}</div>
<ul style="margin-top:10px">${itens.map((i) => { const x = p.itens.indexOf(i); const [e, c] = [preco(i, 'eco'), preco(i, 'comp')]; return `<li class="item"><div style="grid-column:1/3;font-weight:600">${i.qtd} × ${esc(i.nome)}</div><strong>${reais(preco(i, de(i)) * i.qtd)}</strong>${e !== c ? `<div class="par">${[['eco', 'Econômico', e], ['comp', 'Completo', c]].map(([o, t, v]) => `<button type="button" data-a="trocar" data-x="${x}" data-o="${o}" aria-pressed="${de(i) === o}"><span>${t}</span> <span>${reais(v)}</span><span class="fala"> cada, ${esc(i.nome)}</span></button>`).join('')}</div>` : ''}</li>`; }).join('')}</ul>
${falta.length ? `<p class="aviso">A papelaria não tem: ${falta.map((i) => esc(i.nome)).join(', ')}.</p>` : ''}
<p class="soma"><span>Total</span><span>${reais(total(p, de))}</span></p><div class="acoes"><button type="button" class="cheio" data-a="confirmar">Confirmar e mandar separar</button></div><p class="nota" style="margin-top:10px">O pagamento é na retirada.</p></div>`;
}
const separando = (p) => `${topo('Pedido confirmado', 'A papelaria já pode separar o seu material. Avisamos quando ficar pronto.')}<div class="folha"><p class="soma" style="border:0;margin:0;padding:0"><span>Total na retirada</span><span>${reais(total(p, escolhido(p)))}</span></p><div class="acoes"><button type="button" data-a="ver-loja">Separar na papelaria</button></div></div>`;
const pronto = (p) => `${topo('Pode vir buscar', `O seu material está separado na ${LOJA}, em nome de ${esc(p.familia)}.`)}<div class="folha"><p class="soma" style="border:0;margin:0;padding:0"><span>Total na retirada</span><span>${reais(total(p, escolhido(p)))}</span></p><div class="acoes"><button type="button" class="claro" data-a="inicio">Mandar outra lista</button></div></div>`;

/* ---------- Papelaria ---------- */
const abas = () => `<nav class="abas" aria-label="Papelaria">${[['pedidos', 'Pedidos'], ['precos', 'Preços']].map(([t, nome]) => `<button type="button" data-a="tela" data-t="${t}" ${S.tela === t ? 'aria-current="page"' : ''}>${nome}</button>`).join('')}</nav>`;
function loja() {
  const p = pedido(S.aberto);
  if (S.tela === 'pedidos' && p) return p.etapa === 'orcar' ? montar(p) : p.etapa === 'separar' ? separar(p) : resumo(p);
  return abas() + (S.tela === 'precos' ? tabela() : pedidos());
}
function pedidos() {
  const grupos = [['orcar', 'Para orçar', 'Nenhuma lista esperando.'], ['separar', 'Para separar', 'Nada para separar.'], ['enviado', 'Esperando a família', 'Nenhum orçamento em aberto.'], ['pronto', 'Prontos para retirada', '']];
  const orcar = S.pedidos.filter((p) => p.etapa === 'orcar').length;
  return `<p class="topo quem">${LOJA}</p>${topo(orcar ? `${n(orcar, 'lista esperando', 'listas esperando')} orçamento` : 'Tudo orçado')}<div class="folha">${grupos.map(([e, titulo, vazio], g) => {
    const lista = S.pedidos.filter((p) => p.etapa === e);
    if (!lista.length && !vazio) return '';
    return `<h3 ${g ? 'style="margin-top:22px"' : ''}>${titulo}</h3>${lista.map((p) => { const falta = semPreco(p).length; return `<button type="button" class="pedido" data-a="abrir" data-id="${p.id}"><span>${esc(p.familia)}<small>${n(orcaveis(p).length, 'item', 'itens')}${e === 'orcar' ? `, ${falta ? `${falta} sem preço` : 'todos com preço'}` : ''}</small></span><strong>${e === 'orcar' ? 'Orçar' : reais(total(p, escolhido(p)))}</strong></button>`; }).join('') || `<p class="vazio">${vazio}</p>`}`;
  }).join('')}</div>`;
}
const voltar = '<button type="button" class="fino" style="color:#fff;margin-bottom:8px" data-a="fechar">Voltar aos pedidos</button>';
const campos = (nome, v, attr) => ['eco', 'comp'].map((o) => `<input type="text" inputmode="decimal" autocomplete="off" maxlength="10" data-${attr} data-o="${o}" aria-label="${o === 'eco' ? 'Econômico' : 'Completo'}, ${esc(nome)}" value="${semSimbolo(v[o])}">`).join('');
const cabeca = '<div class="precos cab" aria-hidden="true"><span>Preço de cada um</span><span>Econômico</span><span>Completo</span></div>';
const somas = (p) => { const f = semPreco(p).length; return `<div class="duas" style="margin-top:12px"><p>Econômico<br><strong style="font-size:24px">${reais(total(p, 'eco'))}</strong></p><p>Completo<br><strong style="font-size:24px">${reais(total(p, 'comp'))}</strong></p></div>${f ? `<p class="aviso">${n(f, 'item está', 'itens estão')} sem preço. Digite uma vez: na próxima lista ele já vem preenchido.</p>` : ''}<div class="acoes"><button type="button" class="cheio" data-a="enviar" ${f || !orcaveis(p).length ? 'disabled' : ''}>Enviar orçamento</button></div>`; };
const montar = (p) => `${voltar}${topo(`Lista de ${esc(p.familia)}`, 'Os itens e os seus preços já estão preenchidos. Confira e envie.')}<div class="folha">${foto && p.id === S.meu ? `<details><summary>Ver a foto da lista</summary><img class="foto" src="${foto}" alt="Foto da lista enviada pela família"></details>` : ''}${cabeca}${p.itens.map((i, x) => (i.tenho ? '' : `<div class="precos ${i.falta ? 'riscado' : preco(i, 'eco') === null ? 'sem' : ''}" data-linha="${x}"><span><strong style="font-weight:600">${i.qtd} × ${esc(i.nome)}</strong><small>Na lista: ${esc(i.linha)}</small></span>${campos(i.nome, i, `preco="${x}"`)}<label class="nao"><input type="checkbox" data-falta="${x}" ${i.falta ? 'checked' : ''}>Não tenho este item</label></div>`)).join('')}<div id="somas">${somas(p)}</div></div>`;
const separar = (p) => { const de = escolhido(p); const feitos = new Set(p.separados ?? []); const itens = orcaveis(p); return `${voltar}${topo(`Separar para ${esc(p.familia)}`, `${itens.filter((i) => feitos.has(p.itens.indexOf(i))).length} de ${itens.length} separados.`)}<div class="folha"><ul>${itens.map((i) => { const x = p.itens.indexOf(i); return `<li class="item"><input type="checkbox" id="s${x}" data-separado="${x}" ${feitos.has(x) ? 'checked' : ''}><label for="s${x}">${i.qtd} × ${esc(i.nome)}<small>${preco(i, 'eco') === preco(i, 'comp') ? 'Opção única' : de(i) === 'eco' ? 'Econômico' : 'Completo'}</small></label><span>${reais(preco(i, de(i)) * i.qtd)}</span></li>`; }).join('')}</ul><p class="soma"><span>Receber na retirada</span><span>${reais(total(p, de))}</span></p><div class="acoes"><button type="button" class="cheio" data-a="aprontar" ${itens.every((i) => feitos.has(p.itens.indexOf(i))) ? '' : 'disabled'}>Avisar que está pronto</button></div></div>`; };
const resumo = (p) => `${voltar}${topo(p.etapa === 'pronto' ? `Pronto para ${esc(p.familia)}` : 'Orçamento enviado', p.gasto < 1_800_000 ? `Você montou este orçamento em ${relogio(p.gasto)}.` : p.origem ? 'A lista da escola já estava com os preços. A família recebeu na hora.' : '')}<div class="folha"><div class="duas"><p>Econômico<br><strong style="font-size:24px">${reais(total(p, 'eco'))}</strong></p><p>Completo<br><strong style="font-size:24px">${reais(total(p, 'comp'))}</strong></p></div><p class="nota" style="margin-top:14px">${p.etapa === 'pronto' ? 'A família já pode buscar e pagar.' : 'No serviço de verdade, a família recebe o link pelo WhatsApp. Quando ela confirmar, o pedido aparece em “Para separar”.'}</p>${p.id === S.meu ? '<div class="acoes"><button type="button" data-a="ver-familia">Ver o que a família recebe</button></div>' : ''}</div>`;
const achados = () => { const b = S.busca.trim().toLowerCase(); return Object.entries(S.precos).filter(([, v]) => !b || v.nome.toLowerCase().includes(b)); };
const linhasPreco = () => achados().map(([id, v]) => `<div class="precos ${v.eco == null && v.comp == null ? 'sem' : ''}"><span style="font-weight:600">${esc(v.nome)}</span>${campos(v.nome, v, `tabela="${esc(id)}"`)}</div>`).join('') || '<p class="vazio">Nenhum item com esse nome.</p>';
const tabela = () => { const sem = Object.values(S.precos).filter((v) => v.eco == null && v.comp == null).length; return `${topo('Seus preços', `${Object.keys(S.precos).length} itens, ${sem} ainda sem preço. Não precisa preencher tudo: o que você digitar em um orçamento fica guardado aqui.`)}<div class="folha"><label class="nome" for="busca" style="margin-top:0">Buscar item</label><input type="text" id="busca" autocomplete="off" value="${esc(S.busca)}"><div id="linhas" style="margin-top:12px">${cabeca}${linhasPreco()}</div></div>`; };

/* ---------- Desenho e ações ---------- */
function desenhar({ foco } = {}) {
  $('#familia>div').innerHTML = familia();
  $('#loja>div').innerHTML = loja();
  for (const lado of ['familia', 'loja']) { $(`#${lado}`).classList.toggle('vez', S.lado === lado); $(`[data-lado=${lado}]`).setAttribute('aria-pressed', S.lado === lado); }
  const novos = S.pedidos.filter((p) => p.etapa === 'orcar' || p.etapa === 'separar').length;
  $('#novos').hidden = !novos; $('#novos').textContent = novos;
  guardar();
  if (foco) { const alvo = $(foco); if (!alvo) return; alvo.focus({ preventScroll: true }); if (alvo.matches('h2')) scrollTo({ top: 0 }); }
}
const dizer = (t) => { $('#fala').textContent = t; };
const irPara = (lado) => { S.lado = lado; };
function novoPedido(itens, familiaNome = '') {
  if (!itens.length) { erro = 'Não encontramos itens de material nessa lista. Tente outra foto ou digite os itens.'; return desenhar(); }
  erro = '';
  S.pedidos.push({ id: S.seq, familia: familiaNome, etapa: 'revisando', itens, escolha: {} });
  S.meu = S.seq++; S.digitando = false; S.texto = '';
  desenhar({ foco: '#familia h2' });
}
function descartar() {
  if (meu()?.etapa === 'revisando') S.pedidos = S.pedidos.filter((p) => p.id !== S.meu);
  if (foto) URL.revokeObjectURL(foto);
  foto = null; S.meu = null; S.digitando = false; erro = '';
}

async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  const escala = Math.min(1, 1800 / Math.max(img.width, img.height));
  const tela = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * escala), height: Math.round(img.height * escala) });
  tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
  img.close();
  return new Promise((ok, nao) => tela.toBlob((b) => (b ? ok(b) : nao(new Error('imagem'))), 'image/jpeg', 0.88));
}
const claudeNaPagina = Promise.resolve(window.claude?.use?.('sample') ?? null).catch(() => null);
const MENSAGENS = {
  semLeitura: 'A leitura de fotos não está disponível aqui. Digite a lista ou teste com a do exemplo.',
  imagem: 'Não conseguimos abrir essa imagem. Mande uma foto JPG ou PNG.',
  not_granted: 'A leitura precisa da sua permissão para usar o Claude. Mande a foto de novo e autorize, ou digite a lista.',
  rate_limited: 'O limite de leituras foi atingido por enquanto. Tente mais tarde ou digite a lista.',
};
async function lerFoto(arquivo) {
  const vez = new AbortController();
  lendo = vez; erro = ''; desenhar({ foco: '#familia h2' });
  try {
    const pequena = await reduzir(arquivo).catch(() => { throw { code: 'imagem' }; });
    const sample = await Promise.race([claudeNaPagina, new Promise((r) => { setTimeout(r, 20_000, null); })]);
    if (!sample || !(await sample.limits()).images) throw { code: 'semLeitura' };
    const resposta = await sample.json(pedidoDeLeitura(), { images: [pequena], signal: vez.signal, modelTier: 'default' });
    if (lendo !== vez) return;
    lendo = null;
    const itens = lerResposta(resposta);
    if (itens.length) foto = URL.createObjectURL(pequena);
    novoPedido(itens);
  } catch (e) {
    if (lendo !== vez) return;
    lendo = null;
    erro = MENSAGENS[e?.code] ?? 'Não conseguimos ler essa foto. Tente com mais luz e a folha inteira, ou digite a lista.';
    desenhar({ foco: '#familia h2' });
  }
}

const ACOES = {
  digitar() { S.digitando = true; erro = ''; desenhar({ foco: '#texto' }); },
  inicio() { descartar(); desenhar({ foco: '#familia h2' }); },
  cancelar() { lendo?.abort(); lendo = null; desenhar({ foco: '#familia h2' }); },
  escola() { const [e, a, lista] = ESCOLAS[$('#escola').value]; novoPedido(lerTexto(lista), 'Carla'); meu().origem = `${e}, ${a}`; desenhar({ foco: '#familia h2' }); },
  exemplo() { novoPedido(lerTexto(EXEMPLO), 'Carla'); },
  'ler-texto'() { novoPedido(lerTexto(S.texto)); },
  menos(d) { const i = meu().itens[d.x]; i.qtd = Math.max(1, i.qtd - 1); desenhar({ foco: `[data-a=menos][data-x="${d.x}"]` }); },
  mais(d) { const i = meu().itens[d.x]; i.qtd = Math.min(999, i.qtd + 1); desenhar({ foco: `[data-a=mais][data-x="${d.x}"]` }); },
  'somar-item'() { const novos = lerTexto($('#extra').value); if (!novos.length) return $('#extra').focus(); meu().itens.push(...novos); delete meu().origem; dizer(`${novos[0].nome} incluído`); desenhar({ foco: '#extra' }); },
  pedir() {
    const p = meu(); p.familia = p.familia.trim();
    if (!p.familia || !orcaveis(p).length) { erro = p.familia ? 'Deixe pelo menos um item sem marcar.' : 'Escreva o seu nome para a papelaria saber de quem é o pedido.'; return desenhar({ foco: '#nome' }); }
    erro = ''; p.itens = precificar(p.itens, S.precos); p.etapa = p.origem && !semPreco(p).length ? 'enviado' : 'orcar'; desenhar({ foco: '#familia h2' });
  },
  'ver-loja'() { irPara('loja'); S.tela = 'pedidos'; ACOES.abrir({ id: S.meu }); },
  'ver-familia'() { irPara('familia'); desenhar({ foco: '#familia h2' }); },
  padrao(d) { const p = meu(); p.padrao = d.o; p.escolha = {}; desenhar({ foco: `[data-a=padrao][data-o=${d.o}]` }); },
  trocar(d) { meu().escolha[d.x] = d.o; desenhar({ foco: `[data-a=trocar][data-x="${d.x}"][data-o=${d.o}]` }); },
  confirmar() { meu().etapa = 'separar'; desenhar({ foco: '#familia h2' }); },
  tela(d) { S.tela = d.t; S.aberto = null; desenhar({ foco: '#loja h2' }); },
  abrir(d) { const p = pedido(Number(d.id)); S.aberto = p.id; if (p.etapa === 'orcar') { p.itens = p.itens.map((i) => ({ ...i, eco: i.eco ?? S.precos[i.codigo]?.eco ?? null, comp: i.comp ?? S.precos[i.codigo]?.comp ?? null })); p.inicio ??= Date.now(); } desenhar({ foco: '#loja h2' }); },
  fechar() { S.aberto = null; desenhar({ foco: '#loja h2' }); },
  enviar() {
    const p = pedido(S.aberto);
    for (const i of orcaveis(p)) S.precos[i.codigo] = { nome: itemDoCatalogo(i.codigo)?.nome ?? i.nome, eco: i.eco, comp: i.comp };
    p.gasto = Date.now() - p.inicio; p.etapa = 'enviado'; desenhar({ foco: '#loja h2' });
  },
  aprontar() { pedido(S.aberto).etapa = 'pronto'; desenhar({ foco: '#loja h2' }); },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'zerar') { lendo?.abort(); lendo = null; descartar(); S = inicial(); return desenhar({ foco: '#familia h2' }); }
  if (b.dataset.lado) { irPara(b.dataset.lado); return desenhar(); }
  ACOES[b.dataset.a]?.(b.dataset);
});
document.addEventListener('change', (e) => {
  const { dataset: d, checked, id, files } = e.target;
  if (id === 'foto' && files[0]) return lerFoto(files[0]);
  if (d.tenho) { meu().itens[d.tenho].tenho = checked; return desenhar({ foco: `#t${d.tenho}` }); }
  if (d.falta) { pedido(S.aberto).itens[d.falta].falta = checked; return desenhar({ foco: `[data-falta="${d.falta}"]` }); }
  if (d.separado) { const p = pedido(S.aberto); const s = new Set(p.separados ?? []); s[checked ? 'add' : 'delete'](Number(d.separado)); p.separados = [...s]; return desenhar({ foco: `#s${d.separado}` }); }
});
// Digitar não redesenha a tela, para o cursor não sair do campo.
document.addEventListener('input', (e) => {
  const { dataset: d, value, id } = e.target;
  if (id === 'texto') S.texto = value;
  else if (id === 'nome') meu().familia = value;
  else if (id === 'busca') { S.busca = value; $('#linhas').innerHTML = cabeca + linhasPreco(); }
  else if (d.preco) { const p = pedido(S.aberto); const i = p.itens[d.preco]; i[d.o] = centavos(value); $(`[data-linha="${d.preco}"]`).classList.toggle('sem', !i.falta && preco(i, 'eco') === null); $('#somas').innerHTML = somas(p); }
  else if (d.tabela) S.precos[d.tabela][d.o] = centavos(value);
  else return;
  guardar();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'extra') ACOES['somar-item'](); });

function comecar(salvo) {
  let base = salvo?.pedidos ? salvo : null;
  if (!base) { try { base = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* começa do zero */ } }
  S = base?.pedidos && base.precos ? base : inicial();
  desenhar();
}
const quente = window.claude?.hot;
quente?.snapshot?.(() => S);
if (quente?.ready) quente.ready(comecar); else comecar(quente?.data);
