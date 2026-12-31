import { centavos, itemDoCatalogo, lerResposta, lerTexto, linhaRepetida, orcaveis, ordemDaTurma, pedidoDeLeitura, precificar, preco, reais, semPreco, semSimbolo, tabelaInicial, temMaterial, total } from './logica.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (q, um, muitos) => `${q} ${q === 1 ? um : muitos}`;
const CHAVE = 'ta-na-lista-2';
const CORES = ['azul', 'verde', 'petroleo', 'roxo', 'rosa', 'grafite'];
/** O nome e a cor podem vir da página inicial, para a papelaria se ver no exemplo. */
const pedida = new URLSearchParams(location.search);
const LOJA = pedida.get('loja')?.replace(/\s+/g, ' ').trim().slice(0, 60);
const COR = CORES.find((c) => c === pedida.get('cor'));
const nomeDaLoja = () => esc(S.loja);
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
const temFoto = Boolean(window.claude); // fora do Claude não há quem leia a foto, então o exemplo não oferece
let foto = null; // só na memória desta aba
let lendo = null;
let erro = '';
let erroLoja = ''; // some no próximo desenho

function inicial() {
  const precos = tabelaInicial();
  const pedido = (id, familia, etapa, lista, extra = {}) => ({ id, familia, etapa, itens: precificar(lerTexto(lista), precos), escolha: {}, ...extra });
  return {
    loja: LOJA || 'Papelaria Girassol', cor: COR ?? 'azul', lado: 'familia', tela: 'pedidos', aberto: null, meu: null, digitando: false, texto: '', busca: '', precos, seq: 4, escolas: ESCOLAS, nova: { escola: '', turma: '', itens: '' },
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
/** O pedido em que a pessoa tocou: o da família, ou o que a loja está fazendo no balcão. Os dois podem estar na tela ao mesmo tempo. */
const doToque = (d) => (d.p ? pedido(Number(d.p)) : meu());
const lado = (p) => (p.balcao ? '#loja' : '#familia');
const escolhido = (p) => (i) => p.escolha[p.itens.indexOf(i)] ?? p.padrao ?? 'eco';
const relogio = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? n(s, 'segundo', 'segundos') : `${Math.floor(s / 60)} min ${s % 60} s`; };
const naLista = (i) => (linhaRepetida(i) ? '' : `<small>Na lista: ${esc(i.linha)}</small>`);
/** As listas agrupadas por escola, com o índice que cada uma tem em S.escolas. */
const porEscola = () => [...Map.groupBy(S.escolas.map(([escola, turma, lista], x) => ({ escola, turma, lista, x })), (l) => l.escola)]
  .map(([escola, turmas]) => [escola, turmas.sort((a, b) => ordemDaTurma(a.turma) - ordemDaTurma(b.turma) || a.turma.localeCompare(b.turma, 'pt-BR', { numeric: true }))]);
const topo = (titulo, texto = '') => `<div class="topo"><h2 tabindex="-1">${titulo}</h2>${texto && `<p>${texto}</p>`}</div>`;
const qtd = (q) => `<span class="q">${q} ×</span>`;
const etiqueta = (campos) => `<div class="etiqueta"><dl>${campos.filter(([, v]) => v).map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`;
const folha = (linhas, titulo) => `<div class="folha pauta"><p class="letra">${esc(titulo)}</p><ul>${linhas.map(([q, nome]) => `<li class="linha">${q}<span>${esc(nome)}</span></li>`).join('')}</ul></div>`;
const listaDe = (p) => folha(orcaveis(p).map((i) => [qtd(i.qtd), i.nome]), p.origem ?? `Lista de ${p.familia}`);
const dono = (p, ...mais) => etiqueta([['Nome', p.familia], ['Escola', p.origem], ...mais]);

const voltar = '<div class="voltar"><button type="button" class="fino" style="color:#fff" data-a="fechar">Voltar aos pedidos</button></div>';

/* ---------- Família ---------- */
function familia() {
  const p = meu();
  if (lendo) return `${topo('Lendo a sua lista', 'Uma lista cheia pode levar até um minuto.')}<div class="gira" aria-hidden="true"></div><button type="button" class="claro" data-a="cancelar">Cancelar</button>`;
  if (!p) return S.digitando ? digitar() : comeco();
  return etapas(p.etapa) + { revisando, orcar: esperando, enviado: orcamento, separar: separando, pronto }[p.etapa](p);
}
const etapas = (etapa) => { const vez = { orcar: 1, enviado: 1, separar: 2, pronto: 3 }[etapa] ?? 0;
  return `<ol class="etapas" aria-label="Etapas do pedido">${['Lista', 'Orçamento', 'Separação', 'Retirada'].map((t, x) => `<li ${x < vez ? 'class="foi"' : x === vez ? 'aria-current="step"' : ''}>${t}${x < vez ? '<span class="so-leitor">, feito</span>' : ''}</li>`).join('')}</ol>`; };
const avisoErro = () => (erro ? `<p class="aviso" role="alert" style="color:var(--ink)">${esc(erro)}</p>` : '');

const comeco = () => `<p class="quem">${nomeDaLoja()}</p>${topo('Escolha a escola e a turma', 'A lista já está aqui, com os preços da loja.')}
${porEscola().map(([e, turmas]) => `<div class="divisoria"><details open><summary>${esc(e)}<small>${n(turmas.length, 'turma', 'turmas')}</small></summary><div class="turmas">${turmas.map((l) => `<button type="button" class="claro" data-a="escola" data-x="${l.x}" aria-label="${esc(l.turma)}, ${esc(e)}">${esc(l.turma)}</button>`).join('')}</div></details></div>`).join('')}
<h3>Não achou a sua? Mande para a gente</h3><div class="folha">${avisoErro()}${temFoto ? `<div class="visor ativo" style="margin-top:0"><p>Toque para tirar a foto da lista ou escolher um arquivo</p><input type="file" id="foto" aria-label="Foto da lista" accept="image/jpeg,image/png,image/webp"></div>` : ''}<button type="button" class="claro cheio" data-a="digitar">${temFoto ? 'Digitar' : 'Digitar ou colar'} a lista</button><button type="button" class="fino cheio" data-a="exemplo">Usar uma lista pronta</button></div>`;

const digitar = () => `${topo('Digite ou cole a lista')}<div class="folha"><label class="nome" for="texto" style="margin-top:0">Um item por linha</label><textarea id="texto" maxlength="6000">${esc(S.texto)}</textarea>${avisoErro()}<div class="acoes"><button type="button" data-a="ler-texto">Continuar</button><button type="button" class="fino" data-a="inicio">Voltar</button></div></div>`;

const revisando = (p) => `${p.balcao ? voltar + topo('O que o cliente já tem?', 'Risque com ele e acerte as quantidades. O resto entra no orçamento.') : topo('Risque o que já tem em casa', `${n(p.itens.length, 'item encontrado', 'itens encontrados')}. O que você marcar fica riscado e sai do orçamento.`)}
<div class="folha pauta"><p class="letra">${esc(p.origem ?? (p.balcao ? 'Lista do cliente' : 'Minha lista'))}</p><ul>${p.itens.map((i, x) => `<li class="item"><input type="checkbox" id="t${x}${p.balcao ? 'b' : ''}" data-p="${p.id}" data-tenho="${x}" ${i.tenho ? 'checked' : ''}><label for="t${x}${p.balcao ? 'b' : ''}">${esc(i.nome)}${naLista(i)}</label>
<div class="qtd"><button type="button" class="claro" data-a="menos" data-p="${p.id}" data-x="${x}" aria-label="Diminuir ${esc(i.nome)}">−</button><output>${i.qtd}</output><button type="button" class="claro" data-a="mais" data-p="${p.id}" data-x="${x}" aria-label="Aumentar ${esc(i.nome)}">+</button></div>
${i.coletivo ? '<p class="alerta">Parece item de uso coletivo. Pela lei, escola particular não pode exigir da família. Vale perguntar à escola antes de comprar.</p>' : ''}</li>`).join('')}</ul></div>
<div class="folha"><label class="nome" for="extra${p.balcao ? 'b' : ''}" style="margin-top:0">Faltou algum item?</label><div style="display:flex;gap:8px"><input type="text" id="extra${p.balcao ? 'b' : ''}" data-extra data-p="${p.id}" maxlength="120" autocomplete="off"><button type="button" class="claro" data-a="somar-item" data-p="${p.id}">Incluir</button></div>
<label class="nome" for="nome${p.balcao ? 'b' : ''}">${p.balcao ? 'Nome do cliente (opcional)' : 'Seu nome'}</label><input type="text" id="nome${p.balcao ? 'b' : ''}" data-nome data-p="${p.id}" maxlength="60" autocomplete="off" value="${esc(p.familia)}">${p.balcao ? recado() : avisoErro()}
<div class="acoes"><button type="button" class="cheio" data-a="pedir" data-p="${p.id}">${p.balcao ? 'Ver o orçamento' : 'Pedir orçamento'} de ${n(orcaveis(p).length, 'item', 'itens')}</button>${p.balcao ? '' : '<button type="button" class="fino" data-a="inicio">Começar de novo</button>'}</div></div>`;

const esperando = (p) => `${topo(`Recebemos, ${esc(p.familia)}`, `A ${nomeDaLoja()} está conferindo os preços. O orçamento aparece aqui.`)}<div class="acoes solta"><button type="button" data-a="ver-loja">Montar o orçamento na papelaria</button></div>${listaDe(p)}`;

function orcamento(p) {
  const de = escolhido(p); const itens = orcaveis(p); const falta = p.itens.filter((i) => i.falta && !i.tenho);
  const todos = (o) => itens.every((i) => de(i) === o);
  return `${p.balcao ? voltar + topo(`Orçamento de ${esc(p.familia)}`, 'Mostre as duas opções. Dá para trocar item por item.') : topo('Seu orçamento ficou pronto', 'Escolha uma opção. Se quiser, toque em um preço para trocar só aquele item.')}
<div class="duas">${[['eco', 'Econômico'], ['comp', 'Completo']].map(([o, t]) => `<button type="button" class="opcao" data-a="padrao" data-p="${p.id}" data-o="${o}" aria-pressed="${todos(o)}">${t}<strong>${reais(total(p, o))}</strong></button>`).join('')}</div><div class="folha pauta">
<div class="trocar cab" aria-hidden="true"><span>Total de cada item</span><span>Econômico</span><span>Completo</span></div>
<ul>${itens.map((i) => { const x = p.itens.indexOf(i); const [e, c] = [preco(i, 'eco'), preco(i, 'comp')]; return `<li class="trocar">${qtd(i.qtd)}<p>${esc(i.nome)}</p>${e === c ? `<strong>${reais(e * i.qtd)}</strong>` : [['eco', 'econômico', e], ['comp', 'completo', c]].map(([o, t, v]) => `<button type="button" data-a="trocar" data-p="${p.id}" data-x="${x}" data-o="${o}" aria-pressed="${de(i) === o}"><span class="fala">${esc(i.nome)}, ${t}, </span>${semSimbolo(v * i.qtd)}</button>`).join('')}</li>`; }).join('')}</ul>
${falta.length ? `<p class="aviso">${p.balcao ? 'Em falta na loja' : 'A papelaria não tem'}: ${falta.map((i) => esc(i.nome)).join(', ')}.</p>` : ''}
<p class="nota" style="margin-top:10px">${p.balcao ? 'Ao fechar, o pedido vai para “Para separar”. No serviço de verdade, também dá para imprimir este orçamento, com um QR Code para o cliente confirmar de casa.' : 'Ao confirmar, a papelaria separa o material. O pagamento é na loja, na retirada.'}</p>
<div class="fixo lado"><p><span>Total</span><strong>${reais(total(p, de))}</strong></p><button type="button" data-a="confirmar" data-p="${p.id}">${p.balcao ? 'Fechar pedido' : 'Confirmar pedido'}</button></div></div>`;
}
const comprovante = (p) => etiqueta([['Nome', p.familia], ['Retirar em', S.loja], ['Total', reais(total(p, escolhido(p)))]]);
const separando = (p) => `${topo('Pedido confirmado', 'A papelaria já pode separar o seu material. Avisamos quando ficar pronto.')}${comprovante(p)}<div class="acoes solta"><button type="button" data-a="ver-loja">Separar na papelaria</button></div>${listaDe(p)}`;
const pronto = (p) => `${topo('Pode vir buscar', 'Mostre esta etiqueta no balcão.')}${comprovante(p)}<div class="acoes solta"><button type="button" data-a="inicio">Mandar outra lista</button></div>${listaDe(p)}`;

/* ---------- Papelaria ---------- */
const abas = () => `<nav class="abas" aria-label="Papelaria">${[['pedidos', 'Pedidos'], ['listas', 'Listas'], ['precos', 'Preços']].map(([t, nome]) => `<button type="button" data-a="tela" data-t="${t}" ${S.tela === t ? 'aria-current="page"' : ''}>${nome}</button>`).join('')}</nav>`;
function loja() {
  const p = pedido(S.aberto);
  if (S.tela === 'pedidos' && !p && S.balcao) return balcao();
  if (S.tela === 'pedidos' && p?.balcao && ['revisando', 'enviado'].includes(p.etapa)) return p.etapa === 'enviado' ? orcamento(p) : revisando(p);
  if (S.tela === 'pedidos' && p) return p.etapa === 'orcar' ? montar(p) : p.etapa === 'separar' ? separar(p) : resumo(p);
  return abas() + { precos: tabela, listas, pedidos }[S.tela]();
}
const balcao = () => `${voltar}${topo('Atender no balcão', 'Qual é a escola e a turma?')}${porEscola().map(([e, turmas]) => `<div class="divisoria"><details open><summary>${esc(e)}<small>${n(turmas.length, 'turma', 'turmas')}</small></summary><div class="turmas">${turmas.map((l) => `<button type="button" class="claro" data-a="balcao-turma" data-x="${l.x}" aria-label="${esc(l.turma)}, ${esc(e)}">${esc(l.turma)}</button>`).join('')}</div></details></div>`).join('')}
<h3>Não tem essa lista?</h3><div class="folha"><label class="nome" for="textob" style="margin-top:0">Digite a lista, um item por linha</label><textarea id="textob" maxlength="6000" style="min-height:120px">${esc(S.textoBalcao ?? '')}</textarea>${recado()}<div class="acoes"><button type="button" class="cheio" data-a="balcao-texto">Continuar</button></div></div>`;
const somaDosPedidos = () => { const enviados = S.pedidos.filter((p) => ['enviado', 'separar', 'pronto'].includes(p.etapa)); const fechados = enviados.filter((p) => p.etapa !== 'enviado');
  return `<dl class="resumo"><div><dt>Enviados</dt><dd>${enviados.length}</dd></div><div><dt>Viraram pedido</dt><dd>${fechados.length}</dd></div><div><dt>Soma</dt><dd>${reais(fechados.reduce((t, p) => t + total(p, escolhido(p)), 0))}</dd></div></dl>`; };
function pedidos() {
  const grupos = [['orcar', 'Para orçar', 'Nenhuma lista esperando.'], ['separar', 'Para separar', 'Nada para separar.'], ['enviado', 'Esperando a família', 'Nenhum orçamento em aberto.'], ['pronto', 'Prontos para retirada', '']];
  const [orcar, esperam] = ['orcar', 'separar'].map((e) => S.pedidos.filter((p) => p.etapa === e).length);
  return `<p class="quem">${nomeDaLoja()}</p>${topo(orcar ? `${n(orcar, 'lista esperando', 'listas esperando')} orçamento` : esperam ? `${n(esperam, 'pedido', 'pedidos')} para separar` : 'Tudo orçado')}<div class="acoes solta"><button type="button" data-a="balcao">Atender no balcão</button></div>${somaDosPedidos()}${grupos.map(([e, titulo, vazio]) => {
    const lista = S.pedidos.filter((p) => p.etapa === e);
    if (!lista.length && !vazio) return '';
    return `<h3>${titulo}${lista.length ? ` <span class="conta">${lista.length}</span>` : ''}</h3>${lista.length ? `<ul class="fichas">${lista.map((p) => { const falta = semPreco(p).length; return `<li><button type="button" class="pedido ${e}" data-a="abrir" data-id="${p.id}"><b>${esc(p.familia)}</b>${p.origem ? `<span>${esc(p.origem)}</span>` : ''}<small>${n(orcaveis(p).length, 'item', 'itens')}${e === 'orcar' ? `, ${falta ? `${falta} sem preço` : 'todos com preço'}` : ''}</small><strong>${e === 'orcar' ? 'Orçar' : reais(total(p, escolhido(p)))}</strong></button></li>`; }).join('')}</ul>` : `<p class="vaga" style="color:#fff">${vazio}</p>`}`;
  }).join('')}`;
}
const listas = () => `${topo('Listas das escolas', 'Cadastre a lista uma vez. Depois, a família só escolhe a escola e a turma.')}
<details class="folha" ${S.nova.escola || erroLoja ? 'open' : ''}><summary>Cadastrar uma lista</summary>${erroLoja ? `<p class="aviso" role="alert">${esc(erroLoja)}</p>` : ''}<div class="titulos">${[['escola', 'Escola'], ['turma', 'Turma']].map(([k, t]) => `<div><label class="nome" for="nova-${k}">${t}</label><input type="text" id="nova-${k}" data-nova="${k}" maxlength="80" autocomplete="off" value="${esc(S.nova[k])}"></div>`).join('')}</div>
<label class="nome" for="nova-itens">Itens, um por linha</label><textarea id="nova-itens" data-nova="itens" maxlength="6000" style="min-height:120px">${esc(S.nova.itens)}</textarea><div class="acoes"><button type="button" class="cheio" data-a="cadastrar">Cadastrar lista</button></div></details>
${porEscola().map(([escola, turmas]) => `<div class="divisoria"><details open><summary>${esc(escola)}<small>${n(turmas.length, 'turma', 'turmas')}</small></summary>${turmas.map((l) => { const itens = precificar(lerTexto(l.lista), S.precos); const falta = itens.filter((i) => preco(i, 'eco') === null).length; return `<button type="button" class="pedido" data-a="ver-lista" data-x="${l.x}"><span>${esc(l.turma)}<small>${n(itens.length, 'item', 'itens')}, ${falta ? `${falta} sem preço` : 'pronta'}</small></span><strong>Testar<span class="fala"> como família</span></strong></button>`; }).join('')}</details></div>`).join('')}`;
const campos = (nome, v, attr) => ['eco', 'comp'].map((o) => `<input type="text" inputmode="decimal" autocomplete="off" maxlength="10" data-${attr} data-o="${o}" aria-label="${o === 'eco' ? 'Econômico' : 'Completo'}, ${esc(nome)}" value="${semSimbolo(v[o])}">`).join('');
const cabeca = '<div class="precos cab" aria-hidden="true"><span>Preço de cada um</span><span>Econômico</span><span>Completo</span></div>';
const somas = (p) => `<div class="duas totais">${[['eco', 'Econômico'], ['comp', 'Completo']].map(([o, t]) => `<p>${t}<strong>${reais(total(p, o))}</strong></p>`).join('')}</div>`;
const recado = () => (erroLoja ? `<p class="aviso" role="alert">${esc(erroLoja)}</p>` : '');
function montar(p) {
  const itens = p.itens.map((i, x) => ({ i, x })).filter(({ i }) => !i.tenho); const falta = ({ i }) => !i.falta && preco(i, 'eco') === null;
  const linha = ({ i, x }) => `<div class="precos ${i.falta ? 'riscado' : preco(i, 'eco') === null ? 'sem' : ''}" data-linha="${x}">${qtd(i.qtd)}<span><strong>${esc(i.nome)}</strong>${naLista(i)}</span>${campos(i.nome, i, `preco="${x}"`)}<div class="ajustes"><label><input type="checkbox" data-falta="${x}" ${i.falta ? 'checked' : ''}>Não tenho</label></div></div>`;
  const [sem, com] = [itens.filter(falta), itens.filter((v) => !falta(v))];
  return `${voltar}${topo(p.balcao ? 'Confira os preços' : 'Confira os preços e envie', 'Os seus preços já estão preenchidos.')}${dono(p)}<div class="folha pauta">${foto && p.id === S.meu ? `<details><summary>Ver a foto da lista</summary><img class="foto" src="${foto}" alt="Foto da lista enviada pela família"></details>` : ''}${recado()}${sem.length ? `<h3>${n(sem.length, 'item', 'itens')} sem preço</h3><p class="nota">Digite uma vez: na próxima lista ele já vem preenchido.</p>` : ''}${cabeca}${sem.map(linha).join('')}${sem.length && com.length ? `<h3 class="outros">Confira os outros ${com.length}</h3>` : ''}${com.map(linha).join('')}<div class="fixo"><div id="somas">${somas(p)}</div><button type="button" class="cheio" data-a="enviar">${p.balcao ? 'Ver o orçamento' : 'Enviar orçamento'}</button></div></div>`;
}
const separar = (p) => { const de = escolhido(p); const feitos = new Set(p.separados ?? []); const itens = orcaveis(p); return `${voltar}${topo('Separe o material', `${itens.filter((i) => feitos.has(p.itens.indexOf(i))).length} de ${itens.length} separados.`)}${dono(p)}<div class="folha pauta">${recado()}<ul>${itens.map((i) => { const x = p.itens.indexOf(i); return `<li class="item"><input type="checkbox" id="s${x}" data-separado="${x}" ${feitos.has(x) ? 'checked' : ''}><label for="s${x}">${i.qtd} × ${esc(i.nome)}<small>${preco(i, 'eco') === preco(i, 'comp') ? 'Opção única' : de(i) === 'eco' ? 'Econômico' : 'Completo'}</small></label><span>${reais(preco(i, de(i)) * i.qtd)}</span></li>`; }).join('')}</ul><p class="soma"><span>Receber na retirada</span><span>${reais(total(p, de))}</span></p><div class="fixo"><button type="button" class="cheio" data-a="aprontar">Está tudo separado</button></div></div>`; };
const resumo = (p) => `${voltar}${topo(p.etapa === 'pronto' ? 'Pronto para retirar' : 'Orçamento enviado', p.balcao ? '' : p.gasto < 1_800_000 ? `Você montou este orçamento em ${relogio(p.gasto)}.` : p.origem ? 'A lista da escola já estava com os preços. A família recebeu na hora.' : '')}${dono(p, ...(p.etapa === 'pronto' ? [['Receber', reais(total(p, escolhido(p)))]] : []))}<div class="folha"><div class="duas"><p>Econômico<br><strong style="font-size:24px">${reais(total(p, 'eco'))}</strong></p><p>Completo<br><strong style="font-size:24px">${reais(total(p, 'comp'))}</strong></p></div><p class="nota" style="margin-top:14px">${p.etapa === 'pronto' ? `${p.balcao ? 'O cliente' : 'A família'} já pode buscar e pagar.` : 'No serviço de verdade, a família recebe o link pelo WhatsApp. Quando ela confirmar, o pedido aparece em “Para separar”.'}</p>${p.id === S.meu ? '<div class="acoes"><button type="button" data-a="ver-familia">Ver o que a família recebe</button></div>' : ''}</div>`;
const achados = () => { const b = S.busca.trim().toLowerCase(); return Object.entries(S.precos).filter(([, v]) => !b || v.nome.toLowerCase().includes(b)); };
const linhasPreco = () => achados().map(([id, v]) => `<div class="precos ${v.eco == null && v.comp == null ? 'sem' : ''}"><span style="font-weight:600">${esc(v.nome)}</span>${campos(v.nome, v, `tabela="${esc(id)}"`)}</div>`).join('') || '<p class="vazio">Nenhum item com esse nome.</p>';
const tabela = () => { const sem = Object.values(S.precos).filter((v) => v.eco == null && v.comp == null).length; return `${topo('Seus preços', `${Object.keys(S.precos).length} itens, ${sem} ainda sem preço. Não precisa preencher tudo: o que você digitar em um orçamento fica guardado aqui.`)}<div class="folha"><label class="nome" for="busca" style="margin-top:0">Buscar item</label><input type="text" id="busca" autocomplete="off" value="${esc(S.busca)}"><div id="linhas" style="margin-top:12px">${cabeca}${linhasPreco()}</div></div>`; };

/* ---------- Desenho e ações ---------- */
function desenhar({ foco } = {}) {
  $('#familia>div').innerHTML = familia();
  for (const e of [$('#familia'), $('[data-lado=familia]')]) { e.classList.remove(...CORES.map((c) => `cor-${c}`)); e.classList.add(`cor-${S.cor}`); }
  const conta = $('#conta'); conta.hidden = location.pathname !== '/exemplo/'; conta.href = `/criar-conta?${new URLSearchParams({ ...(LOJA && { nome: S.loja }), cor: S.cor })}`;
  $('#loja>div').innerHTML = loja();
  for (const lado of ['familia', 'loja']) { $(`#${lado}`).classList.toggle('vez', S.lado === lado); $(`[data-lado=${lado}]`).setAttribute('aria-pressed', S.lado === lado); }
  const novos = S.pedidos.filter((p) => p.etapa === 'orcar' || p.etapa === 'separar').length;
  $('#novos').hidden = !novos; $('#novos').textContent = novos;
  guardar(); erroLoja = '';
  if (foco) { const alvo = $(foco); if (!alvo) return; const erroNaTela = $('#loja .aviso[role=alert]'); alvo.focus({ preventScroll: true }); if (erroNaTela && $('#loja').contains(alvo)) erroNaTela.scrollIntoView({ block: 'center' }); else if (alvo.matches('h2')) scrollTo({ top: 0 }); }
}
/** O mesmo aviso que a loja recebe no balcão. Só no computador, onde os dois lados aparecem juntos. */
const chegou = (titulo, texto) => { $('#chegou').innerHTML = `<div class="chegou"><p><strong>${esc(titulo)}</strong><span>${esc(texto)}</span></p><button type="button" class="botao" data-a="ver-loja">Abrir</button></div>`; };
const dizer = (t) => { $('#fala').textContent = t; };
const irPara = (lado) => { S.lado = lado; };
function novoPedido(itens, familiaNome = '') {
  if (!itens.length) { erro = 'Não encontramos itens de material nessa lista. Escreva um item por linha, com a quantidade na frente.'; return desenhar(); }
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

/** O atendimento que não virou orçamento some quando a loja sai da tela. */
function largarBalcao() { S.pedidos = S.pedidos.filter((p) => !(p.balcao && p.etapa === 'revisando')); S.balcao = false; S.aberto = null; }
function atender(itens, origem) {
  largarBalcao(); S.aberto = S.seq++;
  S.pedidos.push({ id: S.aberto, familia: '', etapa: 'revisando', itens, escolha: {}, balcao: true, ...(origem && { origem }) });
  desenhar({ foco: '#loja h2' });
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
  escola(d) { const [e, a, lista] = S.escolas[d.x]; novoPedido(lerTexto(lista), 'Carla'); meu().origem = `${e}, ${a}`; desenhar({ foco: '#familia h2' }); },
  'ver-lista'(d) { descartar(); irPara('familia'); ACOES.escola(d); },
  cadastrar() {
    const [escola, turma] = [S.nova.escola, S.nova.turma].map((v) => v.trim()); const itens = lerTexto(S.nova.itens);
    erroLoja = !escola ? 'Escreva o nome da escola.' : !turma ? 'Escreva a turma.' : !itens.length ? 'Escreva pelo menos um item.' : '';
    if (erroLoja) return desenhar({ foco: !escola ? '#nova-escola' : !turma ? '#nova-turma' : '#nova-itens' });
    const igual = (l) => l[0].toLowerCase() === escola.toLowerCase() && l[1].toLowerCase() === turma.toLowerCase();
    S.escolas = [...S.escolas.filter((l) => !igual(l)), [escola, turma, S.nova.itens]]; S.nova = { escola: '', turma: '', itens: '' };
    dizer(`Lista de ${turma}, ${escola} cadastrada`); desenhar({ foco: '#loja h2' });
  },
  exemplo() { novoPedido(lerTexto(EXEMPLO), 'Carla'); },
  'ler-texto'() { const itens = lerTexto(S.texto); novoPedido(temMaterial(itens) ? itens : []); },
  menos(d) { const p = doToque(d); const i = p.itens[d.x]; i.qtd = Math.max(1, i.qtd - 1); desenhar({ foco: `${lado(p)} [data-a=menos][data-x="${d.x}"]` }); },
  mais(d) { const p = doToque(d); const i = p.itens[d.x]; i.qtd = Math.min(999, i.qtd + 1); desenhar({ foco: `${lado(p)} [data-a=mais][data-x="${d.x}"]` }); },
  'somar-item'(d) { const p = doToque(d); const campo = `${lado(p)} [data-extra]`; const novos = lerTexto($(campo).value); if (!novos.length) return $(campo).focus(); p.itens.push(...novos); if (!p.balcao) delete p.origem; dizer(`${novos[0].nome} incluído`); desenhar({ foco: campo }); },
  balcao() { S.balcao = true; S.aberto = null; desenhar({ foco: '#loja h2' }); },
  'balcao-turma'(d) { const [e, a, lista] = S.escolas[d.x]; atender(lerTexto(lista), `${e}, ${a}`); },
  'balcao-texto'() { const itens = lerTexto(S.textoBalcao ?? ''); if (!temMaterial(itens)) { erroLoja = 'Não encontramos material nesse texto. Escreva um item por linha, com a quantidade na frente.'; return desenhar({ foco: '#textob' }); } S.textoBalcao = ''; atender(itens); },
  pedir(d) {
    const p = doToque(d); p.familia = p.familia.trim();
    if (p.balcao) {
      if (!orcaveis(p).length) { erroLoja = 'Deixe pelo menos um item sem riscar.'; return desenhar({ foco: '#loja h2' }); }
      p.familia ||= 'Cliente do balcão'; p.itens = precificar(p.itens, S.precos); p.etapa = semPreco(p).length ? 'orcar' : 'enviado'; p.inicio = Date.now(); return desenhar({ foco: '#loja h2' });
    }
    if (!p.familia || !orcaveis(p).length) { erro = p.familia ? 'Deixe pelo menos um item sem marcar.' : 'Escreva o seu nome para a papelaria saber de quem é o pedido.'; return desenhar({ foco: '#nome' }); }
    erro = ''; p.itens = precificar(p.itens, S.precos); p.etapa = p.origem && !semPreco(p).length ? 'enviado' : 'orcar'; if (p.etapa === 'orcar') chegou(`Lista nova de ${p.familia}`, n(orcaveis(p).length, 'item', 'itens')); desenhar({ foco: '#familia h2' });
  },
  'ver-loja'() { irPara('loja'); S.tela = 'pedidos'; ACOES.abrir({ id: S.meu }); },
  'ver-familia'() { irPara('familia'); desenhar({ foco: '#familia h2' }); },
  padrao(d) { const p = doToque(d); p.padrao = d.o; p.escolha = {}; desenhar({ foco: `${lado(p)} [data-a=padrao][data-o=${d.o}]` }); },
  trocar(d) { const p = doToque(d); p.escolha[d.x] = d.o; desenhar({ foco: `${lado(p)} [data-a=trocar][data-x="${d.x}"][data-o=${d.o}]` }); },
  confirmar(d) { const p = doToque(d); p.etapa = 'separar'; if (p.balcao) return desenhar({ foco: '#loja h2' }); chegou(`${p.familia} confirmou o pedido`, `${n(orcaveis(p).length, 'item', 'itens')} para separar, ${reais(total(p, escolhido(p)))}`); desenhar({ foco: '#familia h2' }); },
  tela(d) { S.tela = d.t; largarBalcao(); desenhar({ foco: '#loja h2' }); },
  abrir(d) { largarBalcao(); const p = pedido(Number(d.id)); S.aberto = p.id; if (p.etapa === 'orcar') { p.itens = p.itens.map((i) => ({ ...i, eco: i.eco ?? S.precos[i.codigo]?.eco ?? null, comp: i.comp ?? S.precos[i.codigo]?.comp ?? null })); p.inicio ??= Date.now(); } desenhar({ foco: '#loja h2' }); },
  fechar() { largarBalcao(); desenhar({ foco: '#loja h2' }); },
  enviar() {
    const p = pedido(S.aberto); const falta = semPreco(p).length;
    erroLoja = !orcaveis(p).length ? 'Deixe pelo menos um item para orçar.' : falta ? `Falta o preço de ${n(falta, 'item', 'itens')}. Preencha ou marque “Não tenho”.` : '';
    if (erroLoja) return desenhar({ foco: falta ? '#loja .sem input' : '#loja h2' });
    for (const i of orcaveis(p)) S.precos[i.codigo] = { nome: itemDoCatalogo(i.codigo)?.nome ?? i.nome, eco: i.eco, comp: i.comp };
    p.gasto = Date.now() - p.inicio; p.etapa = 'enviado'; desenhar({ foco: '#loja h2' });
  },
  aprontar() {
    const p = pedido(S.aberto); const falta = orcaveis(p).filter((i) => !(p.separados ?? []).includes(p.itens.indexOf(i)));
    if (falta.length) { erroLoja = `Falta marcar ${n(falta.length, 'item', 'itens')}.`; return desenhar({ foco: `#s${p.itens.indexOf(falta[0])}` }); }
    p.etapa = 'pronto'; desenhar({ foco: '#loja h2' });
  },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'zerar') { lendo?.abort(); lendo = null; descartar(); $('#chegou').textContent = ''; const { loja: nome, cor } = S; S = { ...inicial(), loja: nome, cor }; return desenhar({ foco: '#familia h2' }); }
  if (b.dataset.lado) { irPara(b.dataset.lado); return desenhar(); }
  if (b.closest('#loja, #chegou')) $('#chegou').textContent = '';
  ACOES[b.dataset.a]?.(b.dataset);
});
document.addEventListener('change', (e) => {
  const { dataset: d, checked, id, files } = e.target;
  if (id === 'foto' && files[0]) return lerFoto(files[0]);
  if (d.tenho) { doToque(d).itens[d.tenho].tenho = checked; return desenhar({ foco: `#${id}` }); }
  if (d.falta) { pedido(S.aberto).itens[d.falta].falta = checked; return desenhar({ foco: `[data-falta="${d.falta}"]` }); }
  if (d.separado) { const p = pedido(S.aberto); const s = new Set(p.separados ?? []); s[checked ? 'add' : 'delete'](Number(d.separado)); p.separados = [...s]; return desenhar({ foco: `#s${d.separado}` }); }
});
// Digitar não redesenha a tela, para o cursor não sair do campo.
document.addEventListener('input', (e) => {
  const { dataset: d, value, id } = e.target;
  if (id === 'texto') S.texto = value;
  else if (id === 'textob') S.textoBalcao = value;
  else if (d.nome !== undefined) doToque(d).familia = value;
  else if (id === 'busca') { S.busca = value; $('#linhas').innerHTML = cabeca + linhasPreco(); }
  else if (d.preco) { const p = pedido(S.aberto); const i = p.itens[d.preco]; i[d.o] = centavos(value); $(`[data-linha="${d.preco}"]`).classList.toggle('sem', !i.falta && preco(i, 'eco') === null); $('#somas').innerHTML = somas(p); }
  else if (d.nova) S.nova[d.nova] = value;
  else if (d.tabela) S.precos[d.tabela][d.o] = centavos(value);
  else return;
  guardar();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.extra !== undefined) ACOES['somar-item'](e.target.dataset); });

function comecar(salvo) {
  let base = salvo?.pedidos ? salvo : null;
  if (!base) { try { base = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* começa do zero */ } }
  S = base?.pedidos && base.precos && base.escolas && base.loja && (!LOJA || LOJA === base.loja) ? base : inicial();
  if (COR) S.cor = COR;
  desenhar();
}
const quente = window.claude?.hot;
quente?.snapshot?.(() => S);
if (quente?.ready) quente.ready(comecar); else comecar(quente?.data);
