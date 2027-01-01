import { createHash } from 'node:crypto';
import { renderSVG } from 'uqr';
import { html } from './html.js';
import { DAY, ENVIOS_TESTE, GUARDAR_DIAS, RASCUNHO_DIAS, VALIDADE_DIAS, fechada, fechadoNaLoja, feitoNaLoja, pago, pediuDeNovo, temEmail } from './db.js';
import { escreverListas, escreverTabela, linhaRepetida, marca as marcaDa, orcaveis, preco, reais, semPreco, semSimbolo, somarItens, total } from './logica.js';

const FUSO = 'America/Sao_Paulo';
export const dia = (ms) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' });
const quando = (ms) => new Date(ms).toLocaleString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const n = (q, um, muitos) => `${q.toLocaleString('pt-BR')} ${q === 1 ? um : muitos}`;
const fone = (d) => d.replace(/^(\d\d)(\d+)(\d{4})$/, '($1) $2-$3');
const zap = (numero, texto) => `https://wa.me/55${numero}?text=${encodeURIComponent(texto)}`;
export const daOpcao = (i) => i.opcao ?? 'eco';
/** "Válido até 15/02" vale o dia 15 inteiro, no horário de Brasília (três horas a menos que o UTC). */
const valeAte = (p) => { const t = p.enviado_em + VALIDADE_DIAS * DAY - 3 * 3_600_000; return t - (t % DAY) + DAY + 3 * 3_600_000 - 1; };
export const vencido = (p, agora = Date.now()) => p.etapa === 'enviado' && valeAte(p) < agora;
/** Hoje e amanhã em palavras: é o que decide se vale mandar um lembrete agora. */
export const prazo = (p, agora = Date.now()) => { const d = dia(valeAte(p)); return vencido(p, agora) ? `venceu em ${d.slice(0, 5)}` : d === dia(agora) ? 'vence hoje' : d === dia(agora + DAY) ? 'vence amanhã' : `vale até ${d.slice(0, 5)}`; };
const respondidoNaHora = (p) => p.enviado_em === p.pedido_em;
/** Falta a loja abrir a conversa. Quem recebeu na página, ou estava no balcão, já viu o orçamento. */
const saiuDoPedido = (p) => p.itens.filter((i) => i.saiu).map((i) => i.nome).join(', ');
const faltaAvisar = (p) => Boolean(p.whatsapp) && !p.avisado_em && (p.etapa === 'pronto' || (p.etapa === 'separar' && Boolean(p.mudou_em)) || (p.etapa === 'enviado' && !vencido(p) && !respondidoNaHora(p) && !feitoNaLoja(p)));

/** A marca de cada opção, quando a papelaria informou. Marca única aparece sozinha. */
const marcasDe = (i) => { const [e, c] = [marcaDa(i, 'eco'), marcaDa(i, 'comp')]; const uma = i.eco == null || i.comp == null || i.eco === i.comp || e === c;
  return (e || c) && html`<small>${uma ? e || c : html`${e && html`Econômico: ${e}`}${e && c && html`<br>`}${c && html`Completo: ${c}`}`}</small>`; };
const naLista = (i) => !linhaRepetida(i) && html`<small>Na lista: ${i.linha}</small>`;

const marca = html`<span class="borracha"><span><b>Tá na</b></span><span><b>Lista</b></span></span>`;
/** Cores que a papelaria pode escolher. Todas têm contraste conferido nos dois temas; vermelho fica de fora porque aqui ele quer dizer erro. */
export const CORES = { azul: 'Azul', verde: 'Verde', petroleo: 'Petróleo', roxo: 'Roxo', rosa: 'Rosa', grafite: 'Grafite' };
const escolherCor = (atual) => html`<fieldset class="cores"><legend>Cor</legend>${Object.entries(CORES).map(([id, nome]) => html`<label class="cor-${id}"><input type="radio" name="cor" value="${id}" ${atual === id && 'checked'}>${nome}</label>`)}</fieldset>`;
/** A imagem que acompanha o link no WhatsApp: na cor da loja, ou a do Tá na Lista. */
const cartaoDa = (loja) => (loja ? `cartao-${loja.cor}.png` : 'cartao.png');
const logo = (loja) => loja.logo > 0 && html`<img class="logo" src="/l/${loja.slug}/logo?v=${loja.logo}" alt="">`;
function pagina({ config, loja, casa, daAdmin, lado = 'neutro', titulo, descricao, noindex = true, atualizar, corpo, menu, previa, classe = '' }) {
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo}</title>
${descricao && html`<meta name="description" content="${descricao}">`}${noindex && html`<meta name="robots" content="noindex">`}
${previa && config.publicUrl && html`<meta property="og:type" content="website"><meta property="og:site_name" content="${casa?.nome ?? 'Tá na Lista'}"><meta property="og:title" content="${previa}"><meta property="og:description" content="${descricao}"><meta property="og:image" content="${config.publicUrl}/${cartaoDa(casa)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`}
${atualizar && html`<noscript><meta http-equiv="refresh" content="8"></noscript>`}
<link rel="icon" href="/icone.svg" type="image/svg+xml">${lado !== 'familia' && html`<link rel="apple-touch-icon" href="/icone-180.png"><link rel="manifest" href="/app.webmanifest">`}
<link rel="preload" href="/fonts/atkinson.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/fontes.css">
<link rel="stylesheet" href="/estilo.css">
<script type="module" src="/app.js"></script>
</head>
<body class="${lado} ${casa && `cor-${casa.cor}`} ${classe}">
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
${loja?.montagem ? html`<aside class="montando" aria-label="Montagem"><span>Você está montando <strong>${loja.nome}</strong></span><a href="/admin/${loja.id}">Voltar à montagem</a></aside>` : ''}<header class="barra">${lado === 'familia' ? html`<a class="casa" href="/l/${casa.slug}">${logo(casa)}<strong>${casa.nome}</strong></a>` : html`<a class="inicio" href="${loja ? '/painel' : daAdmin ? '/admin' : '/'}">${marca}</a>`}
${lado !== 'familia' && html`<nav aria-label="Principal">${daAdmin ? [['/admin', 'Papelarias'], ['/admin/listas', 'Listas guardadas']].map(([u, t]) => html`<a href="${u}" ${menu === u && html`aria-current="page"`}>${t}</a>`) : loja
    ? [['/painel', 'Pedidos'], ['/listas', 'Listas'], ['/precos', 'Preços'], ['/divulgar', 'Divulgar'], ['/plano', 'Plano'], ['/loja', 'Loja']].map(([u, t]) => html`<a href="${u}" ${menu === u && html`aria-current="page"`}>${t}</a>`)
    : html`<a href="/exemplo/">Ver um exemplo</a><a href="/entrar">Entrar</a>`}</nav>`}</header>
<main id="conteudo" tabindex="-1">${corpo}</main>
<footer class="rodape"><p>${casa && lado === 'familia' ? html`<a class="assina" href="/">Feito com ${marca}</a>` : config.contactWhatsapp ? html`Precisa de ajuda? ${externo(zap(config.contactWhatsapp, loja ? `Oi! Sou da ${loja.nome} e preciso de ajuda com o Tá na Lista.` : 'Oi! Tenho uma dúvida sobre o Tá na Lista.'), fone(config.contactWhatsapp), '')}` : config.contactEmail ? html`Precisa de ajuda? <a href="mailto:${config.contactEmail}">${config.contactEmail}</a>` : 'Tá na Lista'}</p><p><a href="/privacidade">Privacidade</a> <a href="/termos">Termos</a></p></footer>
</body>
</html>`.toString();
}
const alerta = (erro) => erro && html`<p class="aviso" role="alert">${erro}</p>`;
const topo = (titulo, texto) => html`<div class="topo"><h1>${titulo}</h1>${texto && html`<p>${texto}</p>`}</div>`;
const campo = (nome, rotulo, { dica, opcional, ...a } = {}) => html`<div class="campo"><label for="${nome}">${rotulo}</label>${dica && html`<p class="nota" id="${nome}-dica">${dica}</p>`}<input id="${nome}" name="${nome}" type="${a.type ?? 'text'}" value="${a.value ?? ''}" autocomplete="${a.autocomplete ?? 'off'}" maxlength="${a.max ?? 120}" ${a.min && html`minlength="${a.min}"`} ${dica && html`aria-describedby="${nome}-dica"`} ${!opcional && 'required'} ${a.foco && 'autofocus'}>${a.type === 'password' && html`<label class="chave" data-ver="${nome}" hidden><input type="checkbox"> Mostrar a senha</label>`}</div>`;
const copiar = (texto, botao, rotulo) => html`<div class="copiar"><label for="copia">${rotulo}</label><textarea id="copia" readonly rows="${Math.min(12, texto.split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / 26)), 0))}">${texto}</textarea><button type="button" class="claro" data-copiar="copia" hidden>${botao}</button></div>`;
const externo = (url, texto, classe = 'botao') => html`<a class="${classe}" href="${url}" target="_blank" rel="noopener noreferrer">${texto}</a>`;

/** Como a papelaria fala com quem vende: WhatsApp, se houver número, ou e-mail. A mensagem já vai escrita. */
const falarConosco = (config, texto, classe = 'botao') => (config.contactWhatsapp ? externo(zap(config.contactWhatsapp, texto), 'Chamar no WhatsApp', classe)
  : config.contactEmail && html`<a class="${classe}" href="mailto:${config.contactEmail}?subject=${encodeURIComponent('Tá na Lista')}&body=${encodeURIComponent(texto)}">Escrever um e-mail</a>`);

/* As peças da papelaria: folha de caderno, etiqueta escolar, divisória de fichário e balão do WhatsApp. */
/** Posições já separadas. A tela guarda como recebeu o pedido, para duas pessoas separarem juntas. */
export const separados = (p) => p.itens.flatMap((i, x) => (i.separado ? [x] : []));
const qtd = (q) => html`<span class="q">${q} ×</span>`;
const folha = (linhas, titulo, classe = '') => html`<div class="folha pauta ${classe}">${titulo && html`<p class="letra">${titulo}</p>`}<ul>${linhas}</ul></div>`;
const linhaDe = (q, nome, resto = '', classe = '') => html`<li class="linha ${classe}">${qtd(q)}<span>${nome}</span>${resto}</li>`;
const etiqueta = (campos) => html`<div class="etiqueta"><dl>${campos.filter(([, v]) => v).map(([t, v]) => html`<div><dt>${t}</dt><dd>${v}</dd></div>`)}</dl></div>`;
const balao = (texto) => html`<div class="balao"><p>${texto}</p></div>`;
const campoFoto = (obrigatorio) => html`<div class="visor" data-visor><p data-visor-texto hidden>Toque para tirar a foto ou escolher um arquivo</p><input type="file" id="fotos" name="fotos" accept="image/jpeg,image/png,image/webp,application/pdf" multiple ${obrigatorio && 'required'} aria-describedby="fotos-dica"></div>`;
const precoRedondo = (c) => reais(c).replace(/,00$/, '');

/* ---------- Página para papelarias ---------- */
const AMOSTRA = [[2, 'Caderno universitário', 2780, 4980], [1, 'Lápis de cor 24 cores', 1990, 4990], [4, 'Lápis preto nº 2', 360, 1000], [1, 'Tesoura sem ponta', 490, 1290, true], [2, 'Cola em bastão', 1380, 2600]];
const somaDaAmostra = (c) => reais(AMOSTRA.reduce((t, i) => t + (i[4] ? 0 : i[c]), 0));
export const inicio = ({ config }) => pagina({
  config, noindex: false, previa: 'Tá na Lista, para papelarias', titulo: 'Tá na Lista: a família faz o orçamento da lista escolar sozinha',
  descricao: 'Para papelarias. Nós cadastramos as listas das escolas com os seus preços, a família toca na turma e faz o orçamento. Sua equipe só separa.',
  corpo: html`<section class="capa"><div class="meia vermelha"><div>
<h1>A família faz o orçamento sozinha. Sua equipe só separa.</h1>
<p class="lide">Transformamos as listas que lotam o seu WhatsApp em pedidos prontos para separar. Nós cadastramos tudo com os seus preços. Você não troca de sistema nem monta loja virtual.</p>
<div class="acoes"><a class="botao sobre" href="/criar-conta">Testar com ${ENVIOS_TESTE} orçamentos grátis</a><a class="botao sobre vazado" href="/exemplo/">Ver o exemplo completo</a></div></div></div>
<div class="meia azul"><div class="cena" data-amostra><h2>Risque o que já tem em casa</h2><div class="folha pauta"><p class="letra">Material, 4º ano</p><ul>${AMOSTRA.map(([q, nome, eco, comp, tem], x) => html`<li class="item"><input type="checkbox" id="a${x}" data-eco="${eco}" data-comp="${comp}" autocomplete="off" ${tem && 'checked'}><label for="a${x}">${q} × ${nome}</label><b>${reais(eco).replace(/^\D+/, '')}</b></li>`)}</ul></div>
<div class="duas" aria-live="polite"><p class="opcao sim">Econômico<strong data-total="eco">${somaDaAmostra(2)}</strong></p><p class="opcao">Completo<strong data-total="comp">${somaDaAmostra(3)}</strong></p></div><p class="exemplo">Preços de exemplo.</p></div></div></section>
<section class="faixa janeiro"><div class="lousa"><h2>Para cada lista que chega</h2><ul>${['Ler a lista no WhatsApp', 'Procurar o preço de cada item', 'Somar e responder', 'Fazer tudo de novo para o colega de turma'].map((t) => html`<li><s>${t}</s></li>`)}<li><strong>Separar o material</strong></li></ul></div>
<div class="partes"><h2>Sobra só a última linha</h2>
<h3>Nós cadastramos</h3><p>Você passa as listas das escolas e a sua tabela de preços. Recebe a loja pronta, com link e cartaz para o balcão. A primeira lista sai em até 2 dias.</p>
<h3>A família se atende</h3><p>Com a resposta na hora ligada, o orçamento aparece assim que ela pede, até de noite. Se a turma não estiver lá, ela ${config.fotos ? 'manda a foto da lista' : 'abre o PDF, cola ou digita a lista'}.</p>
<h3>Você separa e entrega</h3><p>O pedido confirmado chega com nome, escola e valor. O pagamento é direto na sua loja.</p></div></section>
<section class="faixa propria"><form action="/exemplo/" data-aparencia><div><h2>Veja com o nome da sua papelaria</h2><p>Escreva o nome, escolha a cor e abra o exemplo como se a loja já fosse sua. Não precisa de conta.</p>
<div class="campo"><label for="loja">Nome da papelaria</label><input type="text" id="loja" name="loja" maxlength="60" autocomplete="organization"></div>${escolherCor('azul')}<button>Abrir o exemplo da minha loja</button></div>
<div class="previa celular cor-azul" data-previa aria-hidden="true"><div class="casa"><strong>Sua papelaria</strong></div><div class="faixa-previa"><b>Escolha a escola e a turma</b></div>${[['Colégio do bairro', '3º ano', '4º ano'], ['Escola da rua de trás', '1º ano', '2º ano']].map(([e, ...ts]) => html`<div class="divisoria"><div><b>${e}</b><div class="turmas">${ts.map((x) => html`<span class="botao claro">${x}</span>`)}</div></div></div>`)}</div></form></section>
<section class="oferta"><div><h2><span>${precoRedondo(config.priceCents)}</span> pela temporada inteira</h2><p>Um pagamento só, válido até ${dia(config.seasonEnd)}. Sem mensalidade e sem renovação automática.</p><p class="prazo"><strong>Primeira lista pronta em até 2 dias</strong> depois que você manda a lista e os preços. As outras entram em seguida.</p><a class="botao sobre" href="/criar-conta">Criar conta grátis</a></div><ul>
<li>${n(config.listasDoPacote, 'lista de escola cadastrada', 'listas de escolas cadastradas')} para você, com os seus preços</li><li>Orçamentos sem limite, com a marca de cada opção</li><li>Produto em falta sai dos orçamentos, e o pedido já feito pode ser ajustado</li>${config.fotos && html`<li>${n(config.leiturasPlano, 'leitura de foto', 'leituras de foto')}. Depois disso, a lista pode ser digitada</li>`}<li>Página com o seu logotipo, a sua cor e o seu horário</li><li>Um link para cada turma, para mandar no grupo de pais</li><li>Aviso com som quando chega uma lista</li><li>Atendimento no balcão, com orçamento impresso</li><li>Lembrete pronto para quem ainda não confirmou</li><li>Cartaz com QR Code para imprimir</li></ul></section>
<section class="faixa perguntas"><h2>Perguntas comuns</h2>
<details><summary>Já faço isso pelo WhatsApp. Por que mudar?</summary><p>Se chegam poucas listas, talvez você não precise. O Tá na Lista ajuda quando a mesma lista se repete: ela é cadastrada uma vez, e cada família da turma se atende.</p></details>
<details><summary>Preciso trocar o meu sistema de caixa?</summary><p>Não. O Tá na Lista funciona ao lado dele. Ele não controla o estoque nem emite nota.</p></details>
<details><summary>O que eu preciso passar para vocês?</summary><p>As listas das escolas que mais aparecem na sua loja e os preços dos itens, em planilha, foto da tabela ou do seu jeito.</p></details>
<details><summary>Posso conferir antes de a família ver?</summary><p>Pode, você escolhe. Ligando a resposta na hora, a família recebe o orçamento assim que pede uma lista com todos os preços preenchidos. Desligada, você confere cada um antes de enviar.</p></details>
${config.fotos && html`<details><summary>E se a leitura da foto errar?</summary><p>A família confere os itens antes de pedir, e você confere de novo com a foto do lado. Um pedido feito por foto nunca é respondido sozinho.</p></details>`}
<details><summary>A família precisa de aplicativo ou cadastro?</summary><p>Não. Ela abre o link ou o QR Code no navegador do celular e informa só o nome e o WhatsApp.</p></details>
<details><summary>O concorrente vai ver os meus preços?</summary><p>A sua tabela completa só aparece para você. Mas quem pede um orçamento vê os preços daqueles itens, como em um orçamento de papel.</p></details>
<details><summary>E se um item acabar depois do pedido?</summary><p>Você tira o item, o total é refeito e a mensagem para avisar a família fica pronta.</p></details>
<details><summary>A família paga por aqui?</summary><p>Não. O pagamento é feito direto na sua loja, do seu jeito.</p></details>
<details><summary>O WhatsApp é automático?</summary><p>O Tá na Lista prepara a mensagem com o link. Você toca no botão e envia pelo seu próprio WhatsApp.</p></details>
<details><summary>E se eu não gostar?</summary><p>Teste com ${ENVIOS_TESTE} orçamentos antes de pagar. Depois do pagamento, você tem 7 dias para desistir e receber o valor de volta.</p></details>
<details><summary>O que acontece depois de ${dia(config.seasonEnd)}?</summary><p>Nada é cobrado. Você continua entrando na conta e vendo as listas e os preços. O envio de novos orçamentos para, e a sua página passa a mostrar só o seu WhatsApp.</p></details>
${(config.contactWhatsapp || config.contactEmail) && html`<div class="duvida"><h2>Ficou com outra dúvida?</h2><p>Quem responde é a pessoa que faz o Tá na Lista e cadastra as listas.</p><div class="acoes">${falarConosco(config, 'Oi! Vi o site do Tá na Lista e tenho uma dúvida.')}</div></div>`}</section>`,
});

/** Lê o PDF no próprio aparelho e escreve os itens no campo. Sem JavaScript o botão não aparece, e o campo continua servindo. */
const doPdf = (campo, varias) => html`<div class="do-pdf" data-pdf="${campo}" ${varias && 'data-varias'} hidden>${varias && html`<div class="campo"><label for="escola-pdf">Escola dos arquivos (opcional)</label><p class="nota" id="escola-pdf-dica">Se ficar vazio, vale o nome que estiver dentro do PDF.</p><input type="text" id="escola-pdf" maxlength="80" autocomplete="off" list="escolas" aria-describedby="escola-pdf-dica"></div>`}<label class="botao claro"><input type="file" accept="application/pdf,.pdf" ${varias && 'multiple'}>${varias ? 'Abrir os PDFs das escolas' : 'Abrir o PDF da escola'}</label><p class="nota" role="status">${varias ? 'Pode escolher vários de uma vez. ' : ''}O arquivo é lido aqui no seu aparelho e não é enviado.</p><div class="turmas" hidden></div></div>`;

/* ---------- Família ---------- */
const familiar = ({ loja, ...p }) => pagina({ lado: 'familia', casa: loja, ...p, corpo: html`<div class="coluna">${p.corpo}</div>` });
const daLoja = (loja) => html`<p class="quem">${loja.nome}</p>`;

/** Onde fica, quando abre e como falar: o que a família procura antes de sair de casa. */
const onde = (loja) => html`<section class="folha onde"><h2>${loja.endereco ? 'Onde retirar' : 'Fale com a papelaria'}</h2>${loja.endereco && html`<p>${loja.endereco}</p>`}${loja.horario && html`<p class="horario">${loja.horario}</p>`}<div class="acoes">${loja.endereco && externo(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loja.nome}, ${loja.endereco}`)}`, 'Ver no mapa', 'botao claro')}${externo(zap(loja.whatsapp, 'Oi! Vim pela página da lista de material.'), 'Chamar no WhatsApp', 'botao claro')}</div></section>`;
const porEscola = (listas) => [...Map.groupBy(listas, (l) => l.escola)];
const escolherTurma = (escolas, action) => html`<form method="post" action="${action}">${escolas.length > 6 && html`<div class="campo" data-busca hidden><label for="busca">Buscar a escola</label><input type="text" id="busca" autocomplete="off"></div>`}${escolas.map(([escola, turmas]) => html`<div class="divisoria" data-nome="${escola}"><details name="escola" ${escolas.length < 3 && 'open'}><summary>${escola}<small>${n(turmas.length, 'turma', 'turmas')}</small></summary><div class="turmas">${turmas.map((l) => html`<button class="claro" name="lista" value="${l.id}" aria-label="${l.turma}, ${escola}">${l.turma}</button>`)}</div></details></div>`)}</form>`;
export const mandarLista = ({ config, loja, listas = [], podeFoto, erro, texto = '', escolas = porEscola(listas) }) => familiar({
  config, loja, titulo: `Mande a sua lista | ${loja.nome}`, previa: `Lista de material na ${loja.nome}`,
  descricao: `${listas.length ? 'Escolha a escola e a turma' : config.fotos ? 'Mande a foto da lista' : 'Mande a lista'}, marque o que já tem em casa e receba o orçamento.`,
  corpo: html`${topo(listas.length ? 'Escolha a escola e a turma' : 'Mande a lista da escola e receba o orçamento pronto', listas.length > 0 && 'A lista já está aqui, com os preços da loja.')}${alerta(erro)}
${listas.length > 0 && html`${escolherTurma(escolas, `/l/${loja.slug}/lista`)}<h2 class="outra">Não achou a sua? Mande para a gente</h2>`}
${podeFoto ? html`<form class="folha" method="post" action="/l/${loja.slug}" enctype="multipart/form-data" data-enviando="Enviando a foto">
<h2><label for="fotos">Foto ou PDF da lista</label></h2><p class="nota" id="fotos-dica">Até 4 fotos. Pegue a folha inteira, com boa luz. Se aparecer o nome da criança, cubra.</p>
${campoFoto(true)}<button class="cheio">Ler a minha lista</button>
<p class="nota">A foto é lida por inteligência artificial e fica visível para a papelaria. <a href="/privacidade">Privacidade</a></p></form>` : config.fotos && html`<p class="aviso">A leitura de fotos não está disponível agora. Digite ou cole a lista abaixo.</p>`}
<form class="folha" method="post" action="/l/${loja.slug}" enctype="multipart/form-data"><h2><label for="texto">${podeFoto ? 'Ou digite a lista' : 'Abra o PDF, cole ou digite'}</label></h2><p class="nota" id="texto-dica">Um item por linha.${!podeFoto && ' Está no papel? No celular, o Google Lens ou a câmera do iPhone copiam o texto da folha, e você cola aqui.'}</p>${!podeFoto && doPdf('texto')}
<textarea id="texto" name="texto" rows="6" maxlength="6000" required aria-describedby="texto-dica">${texto}</textarea><button class="claro cheio">Continuar</button></form>${onde(loja)}`,
});

/** O plano ou a temporada acabou. Sem este aviso, a família mandaria a lista e esperaria uma resposta que não vem. */
export const lojaFechada = ({ config, loja }) => familiar({
  config, loja, titulo: loja.nome, descricao: `Fale com a ${loja.nome} sobre a sua lista de material.`,
  corpo: html`${topo('A papelaria não está recebendo listas por aqui', 'Fale direto com ela para pedir o seu orçamento.')}${onde(loja)}`,
});

/** O link que circula no grupo de pais: abre direto na lista daquela turma. */
export const umaTurma = ({ config, loja, l }) => familiar({
  config, loja, titulo: `${l.turma}, ${l.escola} | ${loja.nome}`, previa: `Lista de material: ${l.turma}, ${l.escola}`, descricao: `Marque o que já tem em casa e receba o orçamento da ${loja.nome}.`,
  corpo: html`${topo(`${l.turma}, ${l.escola}`, 'Risque o que já tem em casa e receba o orçamento do resto.')}
<form class="folha" method="post" action="/l/${loja.slug}/lista"><button class="cheio" name="lista" value="${l.id}">Começar a minha lista</button><p class="nota">Não precisa de cadastro. Só a papelaria vê o seu pedido.</p></form>
${folha(l.itens.map((i) => linhaDe(i.qtd, i.nome)), n(l.itens.length, 'item na lista', 'itens na lista'))}<p class="solta"><a href="/l/${loja.slug}">É de outra turma? Escolher a escola</a></p>${onde(loja)}`,
});

const paraRiscar = (p) => html`<ul>${p.itens.map((i, x) => html`<li class="item" ${i.acabou && 'data-acabou'}><input type="checkbox" id="tenho${x}" name="tenho${x}" value="1" ${i.tenho && 'checked'}><label for="tenho${x}">${i.nome}${naLista(i)}${i.acabou && html`<small class="esgotou">A papelaria não tem este item agora</small>`}</label>
<input class="qtd" type="number" name="qtd${x}" value="${i.qtd}" min="1" max="999" inputmode="numeric" aria-label="Quantidade de ${i.nome}">
${i.coletivo && html`<p class="alerta">Parece item de uso coletivo. Pela lei, escola particular não pode exigir da família. Vale perguntar à escola antes de comprar.</p>`}</li>`)}</ul>`;
/** A tecla Enter (ou “Ir”, no celular) aciona o primeiro botão do formulário. Sem este, seria o Incluir. */
const botaoDoEnter = html`<button class="so-leitor" tabindex="-1" aria-hidden="true"></button>`;
const maisItens = (aviso) => html`<div class="campo"><label for="extra">Faltou algum item?</label><p class="nota" id="extra-dica">Um por linha.${aviso && ` ${aviso}`}</p><textarea id="extra" name="extra" rows="2" maxlength="2000" aria-describedby="extra-dica"></textarea><button class="claro" name="acao" value="incluir" formnovalidate>Incluir</button></div>`;
function conferir({ p, erro, valores, naHora }) {
  const v = valores ?? p;
  return html`${topo('Risque o que já tem em casa', `${n(p.itens.length, 'item encontrado', 'itens encontrados')}. O que você marcar fica riscado e sai do orçamento.`)}
<form method="post" action="/p/${p.id}/pedir" data-rascunho="${p.id}">${botaoDoEnter}<div class="folha pauta"><p class="letra">${p.origem || 'Minha lista'}</p>${paraRiscar(p)}</div>
<div class="folha">${maisItens(naHora && 'Com item a mais, a papelaria confere antes de mandar o preço.')}
${alerta(erro)}${campo('familia', 'Seu nome', { value: v.familia, autocomplete: 'name', max: 60, foco: erro?.includes('nome') })}${campo('whatsapp', 'Seu WhatsApp, com DDD', { foco: erro?.includes('WhatsApp'), value: p.whatsapp && !valores ? fone(p.whatsapp) : v.whatsapp, type: 'tel', autocomplete: 'tel-national', max: 25, dica: 'A papelaria avisa por ele quando o orçamento ficar pronto.' })}
<button class="cheio" data-contar="Pedir orçamento de">Pedir orçamento</button></div></form>${apagarPedido(p)}`;
}
const apagarPedido = (p) => html`<form method="post" action="/p/${p.id}/apagar" data-confirmar="Apagar esta lista? A foto e os seus dados saem do Tá na Lista."><button class="fino perigo">Apagar esta lista</button></form>`;

/** As duas opções, com troca item por item: na página da família e no balcão. */
/** A loja que tem só um preço por item não mostra duas opções iguais. */
const precoUnico = (p) => orcaveis(p).every((i) => preco(i, 'eco') === preco(i, 'comp'));
function opcoes({ p, erro, action, botao, nota, semEstoque = 'A papelaria não tem' }) {
  const itens = orcaveis(p); const falta = p.itens.filter((i) => i.falta && !i.tenho); const unico = precoUnico(p);
  return html`<form method="post" action="${action}" data-orcamento>${alerta(erro)}<input type="hidden" name="versao" value="${p.enviado_em}">
<div class="duas">${unico ? html`<p class="opcao sim">Total<strong>${reais(total(p, 'eco'))}</strong></p>` : [['eco', 'Econômico'], ['comp', 'Completo']].map(([o, t]) => html`<button type="button" class="opcao" data-todos="${o}" aria-pressed="false">${t}<strong>${reais(total(p, o))}</strong></button>`)}</div><div class="folha pauta">
${falta.length > 0 && html`<p class="aviso">${semEstoque}: ${falta.map((i) => i.nome).join(', ')}.</p>`}
<div class="trocar cab" aria-hidden="true"><span>Total de cada item</span>${!unico && html`<span>Econômico</span><span>Completo</span>`}</div>
<ul>${itens.map((i) => { const x = p.itens.indexOf(i); const [e, c] = [preco(i, 'eco'), preco(i, 'comp')]; return html`<li class="trocar" data-qtd="${i.qtd}">${qtd(i.qtd)}<p>${i.nome}${marcasDe(i)}</p>${e === c ? html`<strong>${reais(e * i.qtd)}</strong><input type="hidden" data-unico="${e}">` : html`<fieldset class="par"><legend class="so-leitor">${i.nome}</legend>${[['eco', 'Econômico', e], ['comp', 'Completo', c]].map(([o, t, v]) => html`<label><input type="radio" name="opcao${x}" value="${o}" data-preco="${v}" ${daOpcao(i) === o && 'checked'}><span class="so-leitor">${t}, </span>${semSimbolo(v * i.qtd)}</label>`)}</fieldset>`}</li>`; })}</ul>
<p class="nota">${nota}</p>
<div class="fixo lado"><p data-total hidden aria-live="polite"><span>Total</span><strong></strong></p><button>${botao}</button></div></div></form>`;
}
function escolher({ p, loja, erro, parada }) {
  if (vencido(p)) return html`${topo('Este orçamento venceu', `Os preços valiam até ${dia(valeAte(p))}. A sua lista continua guardada.`)}<div class="folha"><div class="acoes">${!parada && html`<form method="post" action="/p/${p.id}/renovar"><button>Pedir os preços de hoje</button></form>`}${externo(zap(loja.whatsapp, `Oi! O orçamento de ${p.familia} venceu. Pode atualizar os preços?`), 'Falar com a papelaria', parada ? 'botao' : 'botao claro')}</div></div>${apagarPedido(p)}`;
  return html`${topo('Seu orçamento ficou pronto', `${precoUnico(p) ? 'Confira os itens e os preços.' : 'Escolha uma opção. Se quiser, toque em um preço para trocar só aquele item.'} Preços válidos até ${dia(valeAte(p))}.`)}
${opcoes({ p, erro, action: `/p/${p.id}/confirmar`, botao: 'Confirmar pedido', nota: 'Ao confirmar, a papelaria separa o material. O pagamento é na loja, na retirada.' })}${apagarPedido(p)}`;
}

const ETAPAS = ['Lista', 'Orçamento', 'Separação', 'Retirada'];
const etapas = (etapa) => { const vez = { orcar: 1, enviado: 1, separar: 2, pronto: 3, entregue: 4 }[etapa] ?? 0;
  return html`<ol class="etapas" aria-label="Etapas do pedido">${ETAPAS.map((t, x) => html`<li ${x < vez && html`class="foi"`} ${x === vez && html`aria-current="step"`}>${t}${x < vez && html`<span class="so-leitor">, feito</span>`}</li>`)}</ol>`; };

const espalhar = (loja, turma) => turma && html`<div class="folha turma"><h2>Ajude a turma</h2><p>Mande o link desta lista no grupo de pais. Cada família risca o que já tem e recebe o próprio orçamento. O seu pedido não aparece para ninguém.</p><div class="acoes">${externo(`https://wa.me/?text=${encodeURIComponent(conviteDaTurma(loja, turma))}`, 'Mandar no grupo da turma', 'botao claro')}</div></div>`;
export function pedidoDaFamilia({ config, p, loja, link, turma, erro, valores }) {
  const base = { config, loja, titulo: `Sua lista | ${loja.nome}`, atualizar: ['lendo', 'orcar', 'enviado', 'separar', 'pronto'].includes(p.etapa) };
  const falar = (texto, botao, classe) => externo(zap(loja.whatsapp, texto), botao, classe); const parada = fechada(loja, config.seasonEnd);
  const itens = () => folha(orcaveis(p).map((i) => linhaDe(i.qtd, html`${i.nome}${p.etapa !== 'orcar' && marcaDa(i, daOpcao(i)) && html`<small>${marcaDa(i, daOpcao(i))}</small>`}`)), p.origem || `Lista de ${p.familia}`);
  const comprovante = (...mais) => etiqueta([['Nome', p.familia], ['Retirar em', loja.nome], ['Total', reais(total(p, daOpcao))], ...mais]);
  const saiu = saiuDoPedido(p) && html`<p class="aviso">Saiu do pedido: ${saiuDoPedido(p)}. O total já está atualizado.</p>`;
  const desistir = html`<form method="post" action="/p/${p.id}/cancelar" data-confirmar="Cancelar este pedido? A papelaria é avisada."><button class="fino perigo">Cancelar o pedido</button></form>`;
  const corpo = {
    lendo: () => html`${topo('Lendo a sua lista', 'Uma lista cheia pode levar até um minuto. Esta página continua sozinha.')}<div class="gira" aria-hidden="true"></div>`,
    erro: () => html`${topo('Não deu para ler a lista', p.erro)}<div class="folha acoes">${p.tentativas < 3 && html`<form method="post" action="/p/${p.id}/reler"><button>Tentar de novo</button></form>`}<a class="botao claro" href="/l/${loja.slug}">Mandar outra foto ou digitar</a></div>`,
    revisando: () => conferir({ p, erro, valores, naHora: Boolean(loja.na_hora && p.origem) }),
    orcar: () => html`${topo(`Recebemos, ${p.familia}`, parada ? 'A papelaria não está respondendo por aqui agora. Chame no WhatsApp: a sua lista vai junto.' : 'A papelaria está conferindo os preços. O orçamento aparece nesta mesma página.')}${alerta(erro)}<div class="folha"><p>Guarde este link ou avise a papelaria agora: a sua mensagem já leva o endereço da lista.</p><div class="acoes">${falar(`Oi! Sou ${p.familia} e mandei minha lista escolar pelo Tá na Lista: ${link}`, 'Avisar a papelaria no WhatsApp')}</div></div>${espalhar(loja, turma)}${itens()}${p.itens.some((i) => i.falta && !i.tenho) && html`<p class="aviso">A papelaria não tem agora: ${p.itens.filter((i) => i.falta && !i.tenho).map((i) => i.nome).join(', ')}.</p>`}${apagarPedido(p)}`,
    enviado: () => escolher({ p, loja, erro, parada }),
    separar: () => html`${topo('Pedido confirmado', p.whatsapp ? 'A papelaria já pode separar o seu material e vai avisar quando ficar pronto.' : 'A papelaria já pode separar o seu material. Esta página avisa quando ficar pronto.')}${alerta(erro)}${comprovante(['Endereço', loja.endereco], ['Horário', loja.horario])}<div class="acoes solta">${falar(`Oi! Sou ${p.familia} e confirmei meu pedido pelo Tá na Lista: ${link}`, 'Avisar a papelaria no WhatsApp')}<a class="botao claro" href="/l/${loja.slug}">Fazer a lista de outro filho</a></div>${saiu}${espalhar(loja, turma)}${itens()}${desistir}`,
    pronto: () => html`${topo('Pode vir buscar', 'Mostre esta etiqueta no balcão.')}${alerta(erro)}${comprovante(['Endereço', loja.endereco], ['Horário', loja.horario])}<div class="acoes solta">${falar(`Oi! Sou ${p.familia}, sobre o meu pedido: ${link}`, 'Falar com a papelaria')}</div>${saiu}${itens()}${desistir}`,
    cancelado: () => html`${topo('Pedido cancelado', p.cancelado_por === 'familia' ? 'Você cancelou este pedido. A papelaria não vai separar o material.' : `A ${loja.nome} cancelou este pedido. Se foi engano, fale com ela.`)}<div class="acoes solta"><a class="botao" href="/l/${loja.slug}">Mandar outra lista</a>${falar(`Oi! Sou ${p.familia}, sobre o pedido cancelado: ${link}`, 'Falar com a papelaria', 'botao claro')}</div>${apagarPedido(p)}`,
    entregue: () => html`${topo('Pedido entregue', 'Boas aulas!')}${alerta(erro)}${comprovante()}<div class="acoes solta"><a class="botao" href="/l/${loja.slug}">Mandar outra lista</a></div>${espalhar(loja, turma)}`,
  }[p.etapa]();
  return familiar({ ...base, classe: ['separar', 'pronto', 'entregue'].includes(p.etapa) ? 'bem' : '', corpo: html`${p.etapa === 'cancelado' ? html`<p class="quem">${p.origem || loja.nome}</p>` : etapas(p.etapa)}${base.atualizar ? html`<div data-aguardar="/p/${p.id}/status" data-etapa="${p.etapa}" data-mudou="${p.mudou_em ?? ''}">${corpo}</div>` : corpo}<div hidden data-lembrar="${p.id}" data-loja="${loja.slug}" data-nome="${p.origem || 'Minha lista'}" data-etapa="${p.etapa}"></div>` });
}

/* ---------- Papelaria ---------- */
const deLoja = (p) => pagina({ lado: 'loja', ...p, corpo: html`<div class="coluna ${p.larga && 'larga'} ${p.largura}">${p.corpo}</div>${p.loja && html`<aside class="avisos" aria-label="Avisos" aria-live="polite" data-avisos="/painel/novidades" data-desde="${Date.now()}" data-atual="${p.atual}"></aside>`}` });
export function situacao(loja, config) {
  const so = 'As famílias veem só o seu WhatsApp.';
  if (pago(loja)) return `Plano ativo até ${dia(loja.pago_ate)}.`;
  if (loja.pago_ate) return `Seu plano terminou em ${dia(loja.pago_ate)}. ${so}`;
  if (fechada(loja, config.seasonEnd)) return `A temporada terminou em ${dia(config.seasonEnd)}. ${so}`;
  return loja.envios ? `Teste grátis: ${loja.envios === 1 ? 'resta' : 'restam'} ${n(loja.envios, 'orçamento', 'orçamentos')}.` : 'Você usou os orçamentos do teste.';
}
/** O que merece aviso no balcão: lista que espera orçamento e família que confirmou. Lista respondida na hora não pede nada a ninguém. */
export const novidades = (pedidos, desde, ate) => {
  const novo = (quandoFoi) => quandoFoi >= desde && quandoFoi < ate;
  return pedidos.flatMap((p) => {
    const link = `/painel/p/${p.id}`; const itens = n(orcaveis(p).length, 'item', 'itens');
    if (p.etapa === 'orcar' && (!feitoNaLoja(p) || pediuDeNovo(p)) && novo(p.pedido_em)) return { id: `${p.id}-lista${pediuDeNovo(p) ? `-${p.pedido_em}` : ''}`, nome: p.familia, link, titulo: pediuDeNovo(p) ? `${p.familia} pediu preços novos` : `Lista nova de ${p.familia}`, texto: [p.origem, itens].filter(Boolean).join(', ') };
    if (p.etapa === 'separar' && !fechadoNaLoja(p) && novo(p.confirmado_em)) return { id: `${p.id}-confirmado`, nome: p.familia, link, titulo: `${p.familia} confirmou o pedido`, texto: `${itens} para separar, ${reais(total(p, daOpcao))}` };
    if (p.etapa === 'cancelado' && p.cancelado_por === 'familia' && novo(p.cancelado_em)) return { id: `${p.id}-cancelado`, nome: p.familia, link, titulo: `${p.familia} cancelou o pedido`, texto: p.itens.some((i) => i.separado) ? 'Já havia itens separados. Devolva à prateleira.' : 'Nada tinha sido separado.' };
    return [];
  });
};
export const assinatura = (pedidos) => pedidos.map((p) => p.id.slice(0, 6) + p.etapa + (p.avisado_em ? 1 : '') + (p.mudou_em ?? '')).join('.');

/** O que o link já rendeu: a papelaria vê o resultado sem fazer conta. */
const resumo = (pedidos) => {
  const enviados = pedidos.filter((p) => p.enviado_em); const fechados = pedidos.filter((p) => p.confirmado_em && p.etapa !== 'cancelado');
  return enviados.length > 0 && html`<dl class="resumo"><div><dt>Enviados</dt><dd>${enviados.length}</dd></div><div><dt>Viraram pedido</dt><dd>${fechados.length}</dd></div><div><dt>Soma</dt><dd>${reais(fechados.reduce((s, p) => s + total(p, daOpcao), 0))}</dd></div></dl>`;
};
const som = html`<div class="som"><label class="chave"><input type="checkbox" data-som> Tocar um som quando chegar lista</label><button type="button" class="claro" data-ouvir hidden>Ouvir</button><small data-som-nota>Deixe o Tá na Lista aberto no computador do balcão.</small></div>`;
/** A página inicial promete o cadastro. Quem criou a conta sozinho pede aqui, e a administração passa a poder entrar. */
export function cadastroPorNos(config, loja, listas = 0) {
  if (loja.montagem || !(config.contactWhatsapp || config.contactEmail)) return '';
  if (loja.ajuda) return html`<section class="folha convite" id="ajuda"><h2>Agora, mande a lista e os preços</h2><p>Comece pela lista que mais aparece na loja. Serve foto do papel, PDF, planilha ou a tabela do seu jeito.</p><div class="acoes">${falarConosco(config, `Oi! Sou da ${loja.nome} e pedi o cadastro das listas no Tá na Lista. Vou mandar aqui a lista da escola e os preços.`)}</div><p class="nota">A primeira lista fica pronta em até 2 dias depois que recebemos a lista e os preços. Você pode encerrar o nosso acesso em <a href="/loja#acesso">Loja</a>.</p></section>`;
  return html`<form class="folha convite" method="post" action="/loja/ajuda"><h2>Quer que a gente cadastre?</h2><p>Você manda a lista e os preços, e nós montamos. ${pago(loja) ? `O seu plano inclui até ${n(config.listasDoPacote, 'lista', 'listas')}.` : listas ? `O cadastro de até ${n(config.listasDoPacote, 'lista', 'listas')} faz parte do plano.` : `A primeira lista entra no teste grátis. As outras, até ${config.listasDoPacote}, fazem parte do plano.`}</p><input type="hidden" name="acao" value="pedir"><button>Pedir o cadastro</button><p class="nota">Ao pedir, você deixa a gente entrar na sua conta para cadastrar. Os pedidos das famílias também ficam visíveis para nós até você encerrar, em Loja.</p></form>`;
}
/** Loja nova: o que falta para a página funcionar, na ordem em que faz sentido. Divulgar vem por último: antes disso a família abriria uma página vazia. */
function primeirosPassos({ config, loja, listas, faltam }) {
  const passos = [
    [listas > 0, 'Cadastre a primeira lista', 'Escolha a escola que mais aparece no balcão.', '/listas', 'Cadastrar lista'],
    [listas > 0 && !faltam, 'Preencha os preços', faltam ? `${n(faltam, 'item das suas listas está', 'itens das suas listas estão')} sem preço.` : 'Com todos os preços, a família pode receber o orçamento na hora.', faltam ? '/listas/precos' : '/precos', 'Preencher preços'],
    [loja.logo > 0 || loja.cor !== 'azul' || Boolean(loja.horario), 'Deixe com a cara da loja', 'Logotipo, cor e horário aparecem para as famílias.', '/loja', 'Personalizar'],
    [false, 'Mande o link para as famílias', 'No WhatsApp ou no cartaz com QR Code.', '/divulgar', 'Divulgar'],
  ];
  const vez = passos.findIndex(([feito]) => !feito);
  const pronta = listas > 0 && !faltam;
  // É a promessa da página inicial. Sem este convite, quem se cadastra sozinho só descobre no fim da aba Listas.
  const convite = pronta && !loja.na_hora && html`<form class="folha convite" method="post" action="/listas/na-hora"><h2>Deixe a família se atender sozinha</h2><p>As suas listas têm todos os preços. Com a resposta na hora, o orçamento aparece assim que ela pede, até com a loja fechada.</p><input type="hidden" name="na_hora" value="1"><input type="hidden" name="inicio" value="1"><button>Ligar a resposta na hora</button><p class="nota">Desligada, você confere e envia cada orçamento. Os preços enviados valem por ${VALIDADE_DIAS} dias. Dá para mudar em Listas.</p></form>`;
  const nos = cadastroPorNos(config, loja, listas);
  return html`${convite}${(!pronta || Boolean(loja.ajuda)) && nos}<div class="folha"><h2>${vez ? 'Continue a montagem' : nos ? 'Ou faça por conta própria' : 'Comece por aqui'}</h2><ol class="passos">${passos.map(([feito, titulo, texto, link, acao], x) => html`<li class="${feito ? 'pronto' : x === vez && 'vez'}"><div><h3>${feito || x === vez ? titulo : html`<a href="${link}">${titulo}</a>`}${feito && html`<span class="so-leitor">, feito</span>`}</h3>${!feito && html`<p>${texto}</p>`}${x === vez && html`<a class="botao" href="${link}">${acao}</a>`}</div></li>`)}</ol>${listas > 0 && html`<p class="nota">Quer ver como fica? ${externo(`/l/${loja.slug}`, 'Mande uma lista de teste', '')}.${!pago(loja) && ` Ela usa 1 dos ${ENVIOS_TESTE} orçamentos grátis.`}</p>`}${pronta && Boolean(loja.na_hora) && html`<p class="nota">Resposta na hora ligada. <a href="/listas">Mudar em Listas</a></p>`}</div>`;
}
export function painel({ config, loja, pedidos, listas = 0, faltam = 0 }) {
  const [orcar, separar] = ['orcar', 'separar'].map((e) => pedidos.filter((p) => p.etapa === e).length);
  const avisar = pedidos.filter(faltaAvisar).length;
  // O que ainda dá para fechar fica à vista, com o que vence antes em cima. O que já passou fica recolhido.
  const esperando = pedidos.filter((p) => p.etapa === 'enviado' && !vencido(p)).sort((a, b) => a.enviado_em - b.enviado_em); const vencendo = esperando.filter((p) => /^vence /.test(prazo(p))).length;
  const antigos = (id, titulo, lista) => lista.length > 0 && html`<details class="antigos" id="${id}"><summary><h2>${titulo} <span class="conta">${lista.length}</span></h2></summary>${fichas(id === 'vencidos' ? 'enviado' : 'entregue', lista)}</details>`;
  const grupo = (etapa, titulo, vazio, lista = pedidos.filter((p) => p.etapa === etapa)) => (lista.length > 0 || vazio) && html`<h2>${titulo}${lista.length > 0 && html` <span class="conta">${lista.length}</span>`}</h2>${etapa === 'enviado' && vencendo > 0 && html`<p class="nota">${n(vencendo, 'orçamento vence', 'orçamentos vencem')} até amanhã.</p>`}${lista.length ? emParte(etapa, lista) : html`<p class="vaga">${vazio}</p>`}`;
  // Na temporada são centenas: os primeiros da fila ficam à vista, e a busca abre o resto.
  const emParte = (etapa, lista) => (lista.length < 16 ? fichas(etapa, lista) : html`${fichas(etapa, lista.slice(0, 12))}<details class="antigos mais"><summary>Ver mais ${lista.length - 12}</summary>${fichas(etapa, lista.slice(12))}</details>`);
  const fichas = (etapa, lista) => html`<ul class="fichas">${lista.map((p) => { const falta = semPreco(p).length; return html`<li data-nome="${p.familia} ${p.origem} ${p.whatsapp}"><a class="${etapa}" href="/painel/p/${p.id}"><b>${p.familia}</b>${p.origem && html`<span>${p.origem}</span>`}<small>${n(orcaveis(p).length, 'item', 'itens')}${etapa === 'orcar' && `, ${falta ? `${falta} sem preço` : 'todos com preço'}`}${p.etapa === 'enviado' ? `, ${prazo(p)}` : `. ${quando(p.pedido_em)}`}</small>${(faltaAvisar(p) || pediuDeNovo(p)) && html`<em class="falta-avisar">${pediuDeNovo(p) ? 'Pediu preços novos' : p.etapa === 'separar' ? 'Avise a mudança' : 'Falta avisar'}</em>`}<strong>${etapa === 'orcar' ? 'Orçar' : reais(total(p, daOpcao))}</strong></a></li>`; })}</ul>`;
  return deLoja({
    config, loja, menu: '/painel', atual: assinatura(pedidos), largura: pedidos.length > 0 && 'mesa', titulo: `${orcar ? `(${orcar}) ` : ''}Pedidos | Tá na Lista`,
    corpo: html`${daLoja(loja)}${topo(orcar ? `${n(orcar, 'lista esperando', 'listas esperando')} orçamento` : separar ? `${n(separar, 'pedido', 'pedidos')} para separar` : avisar ? `${n(avisar, 'família', 'famílias')} para avisar` : pedidos.length ? 'Tudo orçado' : listas ? (faltam ? 'Agora, os preços' : 'Pronto para receber listas') : 'Vamos montar a sua loja', situacao(loja, config))}
${(pedidos.length > 0 || listas > 0) && html`<div class="acoes solta"><a class="botao" href="/balcao">Atender no balcão</a></div>`}${resumo(pedidos)}${pedidos.length > 0 && som}${pedidos.length > 6 && html`<div class="campo procurar" data-busca hidden><label for="busca">Buscar por nome, escola ou telefone</label><input type="text" id="busca" autocomplete="off"></div>`}
${pedidos.length ? html`<div class="quadro"><section>${grupo('orcar', 'Para orçar', 'Nenhuma lista esperando.')}</section><section>${grupo('separar', 'Para separar', 'Nada para separar.')}${pedidos.filter((p) => p.etapa === 'separar').length > 1 && html`<p class="juntos"><a class="botao claro" href="/painel/itens">Somar os itens de todos</a></p>`}</section><section>${grupo('pronto', 'Prontos para retirada', 'Nada pronto ainda.')}${grupo('enviado', 'Esperando a família', '', esperando)}${antigos('vencidos', 'Vencidos', pedidos.filter((p) => vencido(p)).reverse())}${antigos('entregues', 'Entregues', pedidos.filter((p) => p.etapa === 'entregue').reverse())}${antigos('cancelados', 'Cancelados', pedidos.filter((p) => p.etapa === 'cancelado').reverse())}</section></div>`
    : html`${primeirosPassos({ config, loja, listas, faltam })}${som}`}`,
  });
}

/** Uma ida só ao estoque: o que falta separar, somado. */
export function itensJuntos({ config, loja, pedidos }) {
  const separar = pedidos.filter((p) => p.etapa === 'separar'); const itens = somarItens(separar);
  return deLoja({
    config, loja, menu: '/painel', titulo: 'Itens para separar | Tá na Lista',
    corpo: html`<p><a class="volta" href="/painel">Voltar aos pedidos</a></p>${topo('Tudo o que falta separar', itens.length ? `${n(separar.length, 'pedido', 'pedidos')} em separação. O que você já marcou como separado não aparece.` : 'Nada para separar agora.')}
${itens.length > 0 && html`<div class="acoes solta"><button type="button" class="claro" data-imprimir hidden>Imprimir</button></div>${folha(itens.map((i) => linhaDe(i.qtd, html`${i.nome}<small>${i.marca && html`<b>${i.marca}</b>, `}${i.opcao && `${i.opcao === 'eco' ? 'Econômico' : 'Completo'}, `}${n(i.pedidos, 'pedido', 'pedidos')}</small>`)), '', itens.some((i) => i.qtd > 99) && 'centenas')}`}`,
  });
}

const naoEntendi = (q) => q > 0 && html`<p class="aviso" role="alert">${n(q, 'preço não foi entendido e ficou como estava', 'preços não foram entendidos e ficaram como estavam')}. Escreva só o número, como 12,90.</p>`;
const doisPrecos = (nome, v, sufixo) => ['eco', 'comp'].map((o) => html`<input type="text" inputmode="decimal" autocomplete="off" maxlength="10" name="${o}${sufixo}" aria-label="${o === 'eco' ? 'Econômico' : 'Completo'}, ${nome}" value="${semSimbolo(v[o])}">`);
const cabeca = html`<div class="precos cab" aria-hidden="true"><span>Preço de cada um</span><span>Econômico</span><span>Completo</span></div>`;
/** Os itens sem preço vêm primeiro: é neles que falta trabalho. O índice continua sendo o da lista guardada. */
function itensComPreco(todos, tirar) {
  const itens = todos.map((i, x) => ({ i, x })).filter(({ i }) => !i.tenho); const falta = ({ i }) => !i.falta && !i.acabou && preco(i, 'eco') === null;
  const linha = ({ i, x }) => html`<div class="precos ${i.falta ? 'riscado' : !i.acabou && preco(i, 'eco') === null && 'sem'}" data-item>${qtd(i.qtd)}<span><strong>${i.nome}</strong>${naLista(i)}${marcasDe(i)}${i.acabou && html`<small class="esgotou">Em falta: não entra nos orçamentos</small>`}</span>${doisPrecos(i.nome, i, x)}
<div class="ajustes"><label><input type="checkbox" name="falta${x}" value="1" ${i.falta && 'checked'}> ${tirar}</label><details><summary>Corrigir item</summary><div class="corrige"><label>Produto<input type="text" name="nome${x}" value="${i.nome}" maxlength="120" list="produtos" autocomplete="off"></label><label>Quantidade<input type="number" name="qtd${x}" value="${i.qtd}" min="1" max="999" inputmode="numeric"></label></div></details></div></div>`;
  const [sem, com] = [itens.filter(falta), itens.filter((v) => !falta(v))];
  // Como esta tela recebeu cada item: o servidor só muda o que foi mexido aqui.
  const visto = JSON.stringify(todos.map((i) => (i.tenho ? 0 : [i.eco ?? null, i.comp ?? null, i.qtd, i.falta ? 1 : 0, i.nome])));
  return html`<input type="hidden" name="visto" value="${visto}">${sem.length > 0 && html`<h2>${n(sem.length, 'item', 'itens')} sem preço</h2>`}<p class="nota">Deixe o completo vazio se você só tiver uma opção.</p>${cabeca}${sem.map(linha)}${sem.length > 0 && com.length > 0 && html`<h2>Confira os outros ${com.length}</h2>`}${com.map(linha)}`;
}
const arquivosDe = (p, arquivos) => arquivos.length > 0 && html`<details class="folha" open><summary>Lista original</summary>${arquivos.map(({ n: k, tipo }) => (tipo === 'application/pdf' ? html`<p><a href="/p/${p.id}/arquivo/${k}">Baixar o PDF da lista</a></p>` : html`<a href="/p/${p.id}/arquivo/${k}" target="_blank" rel="noopener"><img class="foto" src="/p/${p.id}/arquivo/${k}" alt="Foto ${k + 1} da lista. Toque para ampliar."></a>`))}</details>`;

export function pedidoDaLoja({ config, loja, p, arquivos, link, precos, erro }) {
  const voltar = html`<p><a class="volta" href="/painel">Voltar aos pedidos</a></p>`;
  const apagar = html`<form method="post" action="/painel/p/${p.id}/apagar" data-confirmar="Apagar este pedido? A família também deixa de ver."><button class="fino perigo">Apagar pedido</button></form>`;
  const ficha = (...mais) => etiqueta([['Nome', p.familia], ['Escola', p.origem], ['WhatsApp', fone(p.whatsapp)], ['Pedido em', quando(p.pedido_em)], ...mais]);
  const receber = () => ficha(['Receber', reais(total(p, daOpcao))]);
  const oQueMudou = `O seu pedido mudou.${saiuDoPedido(p) && ` Saiu: ${saiuDoPedido(p)}.`} O total ficou em ${reais(total(p, daOpcao)).replace(/\s/g, ' ')}.`;
  const avisoPronto = `Oi, ${p.familia}! Aqui é da ${loja.nome}. O orçamento da sua lista escolar ficou pronto. Veja e escolha aqui: ${link}`;
  const avisoRetirar = `Oi, ${p.familia}! Aqui é da ${loja.nome}. ${p.mudou_em ? `${oQueMudou} O material` : 'Seu material escolar'} está separado e já pode ser retirado.${loja.endereco ? ` Endereço: ${loja.endereco}.` : ''}${loja.horario ? ` Horário: ${loja.horario.replace(/\.$/, '')}.` : ''} Detalhes: ${link}`;
  const avisoLembrete = `Oi, ${p.familia}! Aqui é da ${loja.nome}. O orçamento da lista${p.origem ? ` (${p.origem})` : ' escolar'} está guardado e os preços valem até ${dia(valeAte(p))}. Veja e confirme aqui: ${link}`;
  /** Abre a conversa e anota o horário, para outra pessoa da equipe não avisar de novo. */
  const avisar = (texto, botao, classe = 'botao cheio') => html`${externo(zap(p.whatsapp, texto), botao, `${classe} avisar`)}<p class="nota" data-avisado="/painel/p/${p.id}/avisei" role="status">${p.avisado_em && `Conversa aberta em ${quando(p.avisado_em)}.`}</p>`;
  const jaViu = respondidoNaHora(p) || Boolean(p.avisado_em);
  const venceu = () => html`${topo('Este orçamento venceu', `Os preços valiam até ${dia(valeAte(p))}. Renove para ${p.familia} poder confirmar.`)}${ficha()}<div class="folha"><p>Os itens ficam os mesmos, com os preços e as faltas que estão na sua tabela hoje.</p><form method="post" action="/painel/p/${p.id}/renovar"><button class="cheio">Renovar com os preços de hoje</button></form>${corrigir()}</div>${apagar}`;
  const avisoMudou = `Oi, ${p.familia}! Aqui é da ${loja.nome}. ${oQueMudou} Confira aqui: ${link}`;
  const ajuste = html`<a class="botao claro" href="/painel/p/${p.id}/ajustar">Ajustar o pedido</a>`;
  const voltarEtapa = (botao) => html`<form method="post" action="/painel/p/${p.id}/voltar"><button class="claro">${botao}</button></form>`;
  const cancelar = html`<form method="post" action="/painel/p/${p.id}/cancelar" data-confirmar="Cancelar este pedido? A família vê que ele foi cancelado."><button class="fino perigo">Cancelar o pedido</button></form>`;
  const papel = () => !vencido(p) && html`<a class="botao claro" href="/painel/p/${p.id}/papel">Imprimir o orçamento</a>`;
  const corrigir = () => html`<form method="post" action="/painel/p/${p.id}/reabrir"><button class="claro">Corrigir o orçamento</button></form>`;
  const pagar = !pago(loja) && !p.enviado_em && loja.envios < 1;
  // A lista digitada para um cliente serve a todas as famílias da mesma turma. O nome e o telefone dele não vão junto.
  const guardar = !p.origem && html`<details class="folha"><summary>Guardar como lista de escola</summary><form method="post" action="/painel/p/${p.id}/guardar"><p class="nota">As próximas famílias dessa turma só precisam escolher a escola. Vão só os itens.${p.etapa === 'orcar' && ' Salve os preços antes.'}</p>${campo('escola', 'Escola', { max: 80 })}${campo('turma', 'Turma', { max: 80 })}<button class="claro">Guardar lista</button></form></details>`;
  const telas = {
    orcar: () => html`${feitoNaLoja(p) ? topo('Confira os preços', 'Depois, as duas opções aparecem para mostrar ao cliente.') : topo('Confira os preços e envie', pediuDeNovo(p) ? `O orçamento tinha vencido, e ${p.familia} pediu os preços de hoje.` : 'O que você já usou em outra lista vem preenchido.')}${arquivosDe(p, arquivos)}
<div>${pagar && html`<p class="aviso">Você usou os ${ENVIOS_TESTE} orçamentos grátis. ${feitoNaLoja(p) ? 'Este fica guardado' : `O pedido de ${p.familia} fica guardado`}, e o envio é liberado quando você <a href="/plano">ativar o plano</a>.</p>`}${ficha()}<form class="folha pauta" method="post" action="/painel/p/${p.id}/enviar" data-montar data-avisar>${alerta(erro)}
${itensComPreco(p.itens, 'Não tenho')}
<datalist id="produtos">${Object.values(precos).map((v) => html`<option value="${v.nome}"></option>`)}</datalist>
<div class="fixo"><div class="duas totais" data-totais hidden><p>Econômico<strong></strong></p><p>Completo<strong></strong></p></div><div class="acoes"><button name="acao" value="enviar">${pagar ? 'Ativar o plano' : feitoNaLoja(p) ? 'Ver o orçamento' : 'Enviar orçamento'}</button><button class="claro" name="acao" value="salvar">Salvar</button></div></div></form></div>
${guardar}${apagar}`,
    enviado: () => (vencido(p) ? venceu() : feitoNaLoja(p) ? html`${topo(`Orçamento de ${p.familia}`, `${precoUnico(p) ? 'Confira os itens com o cliente.' : 'Mostre as duas opções. Dá para trocar item por item.'}${p.origem && ` ${p.origem}.`}`)}${fechamento({ p })}
<div class="folha"><h2>Vai pensar em casa?</h2><p>No papel vai um QR Code, para confirmar pelo celular até ${dia(valeAte(p))}.</p><div class="acoes">${papel()}${p.whatsapp && avisar(jaViu ? avisoLembrete : avisoPronto, jaViu ? 'Lembrar no WhatsApp' : 'Mandar no WhatsApp', 'botao claro')}</div>${corrigir()}</div>${guardar}${apagar}` : html`${p.avisado_em ? topo('Esperando a resposta', `O orçamento de ${p.familia} ${prazo(p)}. Se não confirmar, mande um lembrete.`) : jaViu ? topo('Respondido na hora', `${p.familia} já recebeu o orçamento na página. Se não confirmar, mande um lembrete.`) : topo('Agora avise a família', `Orçamento de ${p.familia} pronto. Toque no botão para abrir a conversa com a mensagem escrita.`)}${ficha()}<div class="folha">${balao(jaViu ? avisoLembrete : avisoPronto)}${avisar(jaViu ? avisoLembrete : avisoPronto, jaViu ? 'Lembrar no WhatsApp' : 'Avisar no WhatsApp')}
<div class="duas totais">${precoUnico(p) ? html`<p>Total<strong>${reais(total(p, 'eco'))}</strong></p>` : html`<p>Econômico<strong>${reais(total(p, 'eco'))}</strong></p><p>Completo<strong>${reais(total(p, 'comp'))}</strong></p>`}</div><p class="nota">A família pode confirmar até ${dia(valeAte(p))}. Quando confirmar, o pedido vai para “Para separar”.</p>
<div class="acoes"><a class="botao claro" href="/painel/p/${p.id}/fechar">Confirmar pelo cliente</a>${papel()}</div>${corrigir()}</div>${guardar}${apagar}`),
    separar: () => { const itens = orcaveis(p); return html`${topo('Separe o material', html`<span data-feitos>${itens.filter((i) => i.separado).length}</span> de ${itens.length} separados. <span data-salvo role="status"></span>`)}${ficha()}<div class="acoes solta"><button type="button" class="claro" data-imprimir hidden>Imprimir para separar</button>${ajuste}${fechadoNaLoja(p) && html`<form method="post" action="/painel/p/${p.id}/entregar" data-confirmar="O cliente já levou o material?"><button class="claro">Já entreguei</button></form>`}</div>${p.mudou_em && p.whatsapp && html`<div class="folha"><h2>O pedido mudou</h2>${balao(avisoMudou)}${avisar(avisoMudou, p.avisado_em ? 'Avisar de novo' : 'Avisar a mudança')}</div>`}<form class="folha pauta" method="post" action="/painel/p/${p.id}/separar" autocomplete="off" data-separar data-mudou="${p.mudou_em ?? ''}"><input type="hidden" name="antes" value="${separados(p).join(',')}">${alerta(erro)}<ul>${itens.map((i) => { const x = p.itens.indexOf(i); return html`<li class="item"><input type="checkbox" id="sep${x}" name="sep${x}" value="1" ${i.separado && 'checked'}><label for="sep${x}">${i.qtd} × ${i.nome}<small>${preco(i, 'eco') === preco(i, 'comp') ? 'Opção única' : daOpcao(i) === 'eco' ? 'Econômico' : 'Completo'}${marcaDa(i, daOpcao(i)) && html`: <b>${marcaDa(i, daOpcao(i))}</b>`}</small></label><span>${reais(preco(i, daOpcao(i)) * i.qtd)}</span></li>`; })}</ul>
<p class="soma"><span>Receber na retirada</span><span>${reais(total(p, daOpcao))}</span></p><div class="fixo acoes"><button name="acao" value="pronto">Está tudo separado</button><button class="claro" name="acao" value="salvar">Salvar</button></div></form>${guardar}${cancelar}`; },
    pronto: () => html`${topo('Pronto para retirar', p.whatsapp ? 'Avise a família que já pode buscar.' : 'Este pedido não tem WhatsApp. Entregue quando o cliente voltar.')}${receber()}<div class="folha">${p.whatsapp && html`${balao(avisoRetirar)}${avisar(avisoRetirar, p.avisado_em ? 'Avisar de novo' : 'Avisar no WhatsApp')}`}<form method="post" action="/painel/p/${p.id}/entregar"><button class="${p.whatsapp && 'claro'}">Marcar como entregue</button></form><div class="acoes">${ajuste}${voltarEtapa('Voltar para a separação')}</div></div>${cancelar}`,
    entregue: () => html`${topo('Material entregue')}${receber()}<div class="acoes solta">${voltarEtapa('Desfazer a entrega')}</div>${apagar}`,
    cancelado: () => { const pegos = orcaveis(p).filter((i) => i.separado); return html`${topo('Pedido cancelado', `${p.cancelado_por === 'familia' ? `${p.familia} cancelou pela página` : 'A loja cancelou'} em ${quando(p.cancelado_em)}.`)}${ficha()}<div class="acoes solta">${voltarEtapa('Desfazer o cancelamento')}</div>${pegos.length > 0 && folha(pegos.map((i) => linhaDe(i.qtd, i.nome)), 'Devolver à prateleira')}${apagar}`; },
  };
  return deLoja({ config, loja, menu: '/painel', larga: p.etapa === 'orcar' && arquivos.length > 0, titulo: `${p.familia} | Tá na Lista`, corpo: html`${voltar}${telas[p.etapa]()}` });
}

/** Depois de confirmado: o item que acabou, a quantidade que mudou, o que o cliente lembrou de pedir. */
export const ajustarPedido = ({ config, loja, p, erro, extra = '' }) => deLoja({
  config, loja, menu: '/painel', titulo: `Ajustar ${p.familia} | Tá na Lista`,
  corpo: html`<p><a class="volta" href="/painel/p/${p.id}">Voltar ao pedido</a></p>${topo(`Ajustar o pedido de ${p.familia}`, 'Depois de salvar, a mensagem para avisar a mudança fica pronta.')}
<form method="post" action="/painel/p/${p.id}/ajustar" data-orcamento data-avisar>${alerta(erro)}<input type="hidden" name="versao" value="${p.mudou_em ?? ''}"><div class="folha pauta"><div class="trocar cab" aria-hidden="true"><span>Preço de cada um</span><span>Econômico</span><span>Completo</span></div>
<ul>${p.itens.map((i, x) => { if (i.tenho || (i.falta && !i.saiu)) return false; const [e, c] = [preco(i, 'eco'), preco(i, 'comp')]; return html`<li class="trocar ${i.saiu && 'riscado'}" data-qtd="${i.saiu ? 0 : i.qtd}" data-ajuste>${qtd(i.qtd)}<p>${i.nome}</p>${e === c ? html`<strong>${semSimbolo(e)}</strong><input type="hidden" data-unico="${e}">` : html`<fieldset class="par"><legend class="so-leitor">${i.nome}</legend>${[['eco', 'Econômico', e], ['comp', 'Completo', c]].map(([o, t, v]) => html`<label><input type="radio" name="opcao${x}" value="${o}" data-preco="${v}" ${daOpcao(i) === o && 'checked'}><span class="so-leitor">${t}, </span>${semSimbolo(v)}</label>`)}</fieldset>`}
<div class="ajustes"><label><input type="checkbox" name="tirar${x}" value="1" ${i.saiu && 'checked'} aria-label="Tirar do pedido: ${i.nome}"> Tirar</label><label>Quantidade <input type="number" name="qtd${x}" value="${i.qtd}" min="1" max="999" inputmode="numeric" aria-label="Quantidade: ${i.nome}"></label></div></li>`; })}</ul></div>
<div class="folha"><label for="extra">Incluir outros itens</label><p class="nota" id="extra-dica">Um por linha, com a quantidade na frente. Entram na opção econômica, com o preço da sua tabela.</p><textarea id="extra" name="extra" rows="2" maxlength="2000" aria-describedby="extra-dica">${extra}</textarea></div>
<div class="folha fecho lado"><p data-total hidden aria-live="polite"><span>Total dos itens acima</span><strong></strong></p><button>Salvar</button></div></form>`,
});

/* ----- Balcão ----- */
const fechamento = ({ p, erro }) => (vencido(p) ? html`<p class="aviso">Este orçamento venceu em ${dia(valeAte(p))}. Corrija para atualizar os preços.</p>`
  : opcoes({ p, erro, action: `/painel/p/${p.id}/fechar`, botao: 'Fechar pedido', nota: 'Ao fechar, o pedido vai para “Para separar”.', semEstoque: 'Em falta na loja' }));
export const fecharPedido = ({ config, loja, p, erro }) => deLoja({
  config, loja, menu: '/painel', titulo: `${p.familia} | Tá na Lista`,
  corpo: html`<p><a class="volta" href="/painel/p/${p.id}">Voltar ao pedido</a></p>${topo(`Orçamento de ${p.familia}`, 'Marque o que o cliente escolheu e feche o pedido por ele.')}${fechamento({ p, erro })}`,
});
export const balcao = ({ config, loja, listas, podeFoto, erro, texto = '' }) => deLoja({
  config, loja, menu: '/painel', titulo: 'Atender no balcão | Tá na Lista',
  corpo: html`<p><a class="volta" href="/painel">Voltar aos pedidos</a></p>${topo('Atender no balcão', listas.length ? 'Qual é a escola e a turma?' : 'Digite a lista do cliente. O orçamento sai na hora.')}${alerta(erro)}
${listas.length > 0 && html`${escolherTurma(porEscola(listas), '/balcao/lista')}<h2 class="outra">Não tem essa lista?</h2>`}
${podeFoto && html`<form class="folha" method="post" action="/balcao" enctype="multipart/form-data" data-enviando="Enviando a foto"><h2><label for="fotos">Foto ou PDF da lista</label></h2><p class="nota" id="fotos-dica">Até 4 fotos da mesma lista.</p>${campoFoto(true)}<button class="cheio">Ler a lista</button></form>`}
<form class="folha" method="post" action="/balcao" enctype="multipart/form-data"><h2><label for="texto">Digite a lista</label></h2><p class="nota" id="texto-dica">Um item por linha, com a quantidade na frente.</p>${doPdf('texto')}<textarea id="texto" name="texto" rows="6" maxlength="6000" required aria-describedby="texto-dica">${texto}</textarea><button class="cheio">Continuar</button></form>`,
});
export function rascunhoDoBalcao({ config, loja, p, erro, valores }) {
  const v = valores ?? { familia: p.familia, whatsapp: fone(p.whatsapp) };
  const descartar = html`<form method="post" action="/balcao/${p.id}/apagar" data-confirmar="Descartar este atendimento?"><button class="fino perigo">Descartar</button></form>`;
  const corpo = {
    lendo: () => html`${topo('Lendo a lista', 'Uma lista cheia pode levar até um minuto. Esta página continua sozinha.')}<div class="gira" aria-hidden="true"></div>`,
    erro: () => html`${topo('Não deu para ler a lista', p.erro)}<div class="folha"><div class="acoes">${p.tentativas < 3 && html`<form method="post" action="/p/${p.id}/reler"><button>Tentar de novo</button></form>`}<a class="botao claro" href="/balcao">Digitar a lista</a></div></div>`,
    revisando: () => html`${topo('O que o cliente já tem?', 'Risque com ele e acerte as quantidades. O resto entra no orçamento.')}
<form method="post" action="/balcao/${p.id}" data-rascunho="${p.id}" data-no-balcao>${botaoDoEnter}${alerta(erro)}<div class="folha pauta"><p class="letra">${p.origem || 'Lista do cliente'}</p>${paraRiscar(p)}</div>
<div class="folha">${maisItens()}${campo('familia', 'Nome do cliente (opcional)', { value: v.familia, opcional: true, max: 60, dica: 'Ajuda a achar o pedido depois.' })}${campo('whatsapp', 'WhatsApp, com DDD (opcional)', { value: v.whatsapp, opcional: true, type: 'tel', max: 25, dica: 'Para avisar quando o material estiver separado.' })}
<button class="cheio" data-contar="Ver o orçamento de">Ver o orçamento</button></div></form>${descartar}`,
  }[p.etapa]();
  return deLoja({ config, loja, menu: '/painel', atualizar: p.etapa === 'lendo', titulo: 'Atender no balcão | Tá na Lista', corpo: html`<p><a class="volta" href="/balcao">Outra lista</a></p>${p.etapa === 'lendo' ? html`<div data-aguardar="/p/${p.id}/status" data-etapa="lendo">${corpo}</div>` : corpo}` });
}
/** O papel que o cliente leva: as duas opções e um QR Code que abre o mesmo orçamento no celular. */
export function orcamentoImpresso({ config, loja, p, link }) {
  const falta = p.itens.filter((i) => i.falta && !i.tenho); const valor = (i, o) => semSimbolo(preco(i, o) * i.qtd);
  return pagina({
    config, loja, lado: 'loja', menu: '/painel', titulo: `Orçamento de ${p.familia} | ${loja.nome}`,
    corpo: html`<div class="imprimir acoes"><button type="button" data-imprimir hidden>Imprimir</button><a class="botao claro" href="/painel/p/${p.id}">Voltar ao pedido</a></div>
<article class="papel cor-${loja.cor}"><header>${logo(loja)}<div><p class="nome-da-loja">${loja.nome}</p><p>${[loja.endereco, loja.horario, `WhatsApp ${fone(loja.whatsapp)}`].filter(Boolean).map((v) => html`<span>${v}</span>`)}</p></div></header>
<h1>Orçamento de ${p.familia}</h1><p>${p.origem && `${p.origem}. `}Preços válidos até ${dia(valeAte(p))}.</p>
<table><thead><tr><th scope="col">Qtd.</th><th scope="col">Item</th>${precoUnico(p) ? html`<th scope="col">Preço</th>` : html`<th scope="col">Econômico</th><th scope="col">Completo</th>`}</tr></thead><tbody>${orcaveis(p).map((i) => html`<tr><td>${i.qtd}</td><th scope="row">${i.nome}${marcasDe(i)}</th><td>${valor(i, 'eco')}</td>${!precoUnico(p) && html`<td>${valor(i, 'comp')}</td>`}</tr>`)}</tbody><tfoot><tr><td></td><th scope="row">Total</th><td>${reais(total(p, 'eco'))}</td>${!precoUnico(p) && html`<td>${reais(total(p, 'comp'))}</td>`}</tr></tfoot></table>
${falta.length > 0 && html`<p>Em falta na loja: ${falta.map((i) => i.nome).join(', ')}.</p>`}
<div class="confirme"><img src="data:image/svg+xml;base64,${Buffer.from(renderSVG(link, { ecc: 'M', border: 2 })).toString('base64')}" alt="QR Code deste orçamento" width="132" height="132"><div><h2>Confirme pelo celular</h2><p>Aponte a câmera, ${precoUnico(p) ? 'confira' : 'escolha a opção'} e confirme. A loja separa o material para você buscar.</p></div></div></article>`,
  });
}

const faltaPreco = (l) => l.itens.filter((i) => !i.acabou && preco(i, 'eco') === null).length;
export const assinaturaDeLeituras = (leituras) => leituras.map((l) => `${l.id.slice(0, 6)}${l.etapa}${l.tentativas}`).join('.');
export function listas({ config, loja, listas: todas, leituras = [], podeFoto, precosSalvos, erros = [], salvas = 0, v = {} }) {
  const prontas = todas.filter((l) => !faltaPreco(l)).length; const sem = todas.length - prontas;
  return deLoja({
    config, loja, menu: '/listas', titulo: 'Listas das escolas | Tá na Lista',
    corpo: html`${topo('Listas das escolas', todas.length ? `${n(todas.length, 'lista cadastrada', 'listas cadastradas')}, ${prontas} com todos os preços.` : 'Cadastre a lista uma vez. Depois, a família só escolhe a escola e a turma.')}
${Boolean(loja.ajuda) && cadastroPorNos(config, loja)}${erros.length > 0 && html`<div class="aviso" role="alert"><p>${salvas > 0 && `${n(salvas, 'lista foi salva', 'listas foram salvas')}. `}Confira:</p><ul class="simples">${erros.slice(0, 8).map((e) => html`<li>${e}</li>`)}</ul></div>`}
${leituras.length > 0 && html`<p class="aviso novidade" data-novidades="/listas/novidades" data-atual="${assinaturaDeLeituras(leituras)}" data-titulo="Lista lida" role="status" hidden>Uma leitura terminou. <a href="/listas">Atualizar as listas</a></p>
<div class="folha"><h2>Fotos em leitura</h2><ul class="simples leituras">${leituras.map((l) => html`<li><strong>${l.nome.replace('|', ', ')}</strong><p>${l.etapa === 'lendo' ? 'Lendo. Pode mandar a próxima.' : l.erro}</p>${l.etapa === 'erro' && html`<div class="acoes">${l.tentativas < 3 && html`<form method="post" action="/p/${l.id}/reler"><button class="claro">Tentar de novo</button></form>`}<form method="post" action="/p/${l.id}/apagar"><button class="fino">Descartar</button></form></div>`}</li>`)}</ul></div>`}
${precosSalvos && !sem && html`<div class="aviso" role="status"><p>Preços salvos. ${todas.length === 1 ? 'A lista está pronta' : 'Todas as listas estão prontas'}.</p><p>${loja.na_hora ? html`<a href="/divulgar">Mandar o link para as famílias</a>` : html`<a href="#na-hora">Ligar a resposta na hora</a>`}</p></div>`}
${sem > 0 && html`<p class="aviso">${n(sem, 'lista tem item sem preço', 'listas têm itens sem preço')}. <a href="/listas/precos">Preencher todos de uma vez</a></p>`}
<details class="folha" ${(!todas.length || v.escola || erros.length > 0) && 'open'}><summary>Cadastrar uma lista</summary><form method="post" action="/listas/foto" enctype="multipart/form-data" data-enviando="Enviando"><div class="titulos"><div class="campo"><label for="escola">Escola</label><input type="text" id="escola" name="escola" value="${v.escola ?? ''}" maxlength="80" required autocomplete="off" list="escolas"></div><div class="campo"><label for="turma">Turma</label><input type="text" id="turma" name="turma" value="${v.turma ?? ''}" maxlength="80" required autocomplete="off"></div></div><datalist id="escolas">${porEscola(todas).map(([e]) => html`<option value="${e}"></option>`)}</datalist>
${podeFoto && html`<div class="campo"><label for="fotos">Foto ou PDF</label><p class="nota" id="fotos-dica">Até 4 fotos da mesma lista.</p>${campoFoto(false)}</div>`}
<div class="campo"><label for="itens">${podeFoto ? 'Ou digite os itens' : 'Itens'}</label><p class="nota" id="itens-dica">Um por linha, com a quantidade na frente.</p>${doPdf('itens')}<textarea id="itens" name="itens" rows="4" maxlength="6000" ${!podeFoto && 'required'} aria-describedby="itens-dica">${v.itens ?? ''}</textarea></div><button>Cadastrar lista</button></form></details>
<details class="folha"><summary>Cadastrar várias, ou abrir os PDFs</summary><form method="post" action="/listas">${doPdf('varias', true)}<label for="varias">Listas</label><p class="nota" id="varias-dica">Comece cada lista com uma linha assim: # Escola | Turma. A mesma escola e turma substitui a anterior.</p><textarea id="varias" name="varias" rows="8" required aria-describedby="varias-dica" placeholder="# Colégio Exemplo | 4º ano&#10;2 cadernos universitários&#10;1 tesoura sem ponta"></textarea><button>Cadastrar listas</button></form></details>
${todas.length > 0 && html`${porEscola(todas).map(([escola, turmas]) => { const falta = turmas.filter(faltaPreco).length; return html`<div class="divisoria"><details ${todas.length < 7 && 'open'}><summary>${escola}<small>${n(turmas.length, 'turma', 'turmas')}, ${falta ? `${falta} com item sem preço` : turmas.length === 1 ? 'pronta' : 'todas prontas'}</small></summary><ul class="pedidos">${turmas.map((l) => html`<li><a href="/listas/${l.id}"><span>${l.turma}<small>${n(l.itens.length, 'item', 'itens')}</small></span><strong>${faltaPreco(l) ? `${faltaPreco(l)} sem preço` : 'Pronta'}</strong></a></li>`)}</ul></details></div>`; })}
<form class="folha depois" id="na-hora" method="post" action="/listas/na-hora"><h2>Resposta na hora</h2><label class="chave"><input type="checkbox" name="na_hora" value="1" ${loja.na_hora ? 'checked' : ''}> Enviar o orçamento sozinho quando a lista estiver pronta</label><p class="nota">Vale só para listas de escola com todos os preços. Os preços enviados valem por ${VALIDADE_DIAS} dias: ligue apenas se a tabela estiver em dia. Acabou um produto? Marque “Em falta” em <a href="/precos">Preços</a>.</p><button class="claro">Salvar</button></form>`}
${todas.length > 0 && html`<details class="folha"><summary>Copiar todas as listas</summary><p class="nota">Sem os preços. Guarde como cópia de segurança.</p>${copiar(escreverListas(todas), 'Copiar', 'Listas em texto')}</details>`}${!loja.ajuda && cadastroPorNos(config, loja, todas.length)}`,
  });
}
export const precosQueFaltam = ({ config, loja, faltam, salvo, confira = 0 }) => deLoja({
  config, loja, menu: '/listas', titulo: 'Preços que faltam | Tá na Lista',
  corpo: html`<p><a class="volta" href="/listas">Voltar às listas</a></p>${topo('Preços que faltam', faltam.length ? `${faltam.length === 1 ? 'Só mais 1 item.' : `${faltam.length} itens, começando pelos que aparecem em mais listas. Pode salvar pela metade e continuar depois.`}` : 'Todas as listas têm todos os preços.')}${naoEntendi(confira)}${salvo && !confira && faltam.length > 0 && html`<p class="aviso" role="status">Salvo. Continue quando quiser.</p>`}${!faltam.length && html`<div class="folha"><h2>As listas estão prontas para as famílias</h2><div class="acoes"><a class="botao" href="/divulgar">Divulgar a loja</a><a class="botao claro" href="/listas">Ver as listas</a></div></div>`}
${faltam.length > 0 && html`<form class="folha" method="post" action="/listas/precos" data-avisar><p class="nota">Livro didático, uniforme ou outro item que a loja não vende? Marque “Não vendo”. Ele sai do orçamento, a família é avisada, e a lista fica pronta.</p>${cabeca}${faltam.map((i) => html`<div class="precos"><span><strong>${i.nome}</strong><small>${n(i.listas, 'lista', 'listas')}</small><label class="acabou"><input type="checkbox" name="falta:${i.codigo}" value="1"> Não vendo<span class="so-leitor">, ${i.nome}</span></label></span>${doisPrecos(i.nome, { eco: null, comp: null }, `:${i.codigo}`)}</div>`)}<div class="acoes fixo"><button>Salvar preços</button></div></form>
<details class="folha"><summary>Usar a planilha do sistema da loja</summary><p class="nota">O site procura nela os itens que faltam. Você confere antes de guardar.</p><form method="post" action="/precos/colar"><label for="colado">Planilha com nome e preço de venda</label><textarea id="colado" name="colado" rows="5" required></textarea><button>Ler a planilha</button></form></details>
<details class="folha"><summary>Pedir os preços pelo WhatsApp</summary><p class="nota">Mande para quem sabe os preços. Depois, cole a resposta em Preços, Colar de uma planilha.</p>${copiar(`Pode completar com o preço econômico e o completo? Exemplo, Estojo: 14,90 / 49,90\n${faltam.map((i) => `${i.nome}:`).join('\n')}`, 'Copiar mensagem', 'Mensagem')}</details>`}`,
});
/** Como a tela recebeu a lista: se ela mudou em outro lugar, o servidor não grava por cima. */
export const versaoDaLista = (l) => createHash('sha256').update(JSON.stringify(l.itens.map((i) => [i.codigo, i.nome, i.qtd]))).digest('base64url').slice(0, 12);
export const umaLista = ({ config, loja, l, foto, precos, link, salvo, copiada, mudou, erroDaCopia, v = {} }) => {
  const falta = faltaPreco(l);
  return deLoja({
    config, loja, menu: '/listas', larga: Boolean(foto), titulo: `${l.turma}, ${l.escola} | Tá na Lista`,
    corpo: html`<p><a class="volta" href="/listas">Voltar às listas</a></p>${topo(`${l.turma}, ${l.escola}`, falta ? `${n(falta, 'item está', 'itens estão')} sem preço. O preço digitado aqui vale para todas as listas.` : 'Todos os itens têm preço.')}${mudou && alerta('Esta lista mudou em outra tela. Veja como ficou e faça a sua mudança de novo.')}${salvo && html`<p class="aviso" role="status">Lista salva.</p>`}${copiada && html`<p class="aviso" role="status">Lista copiada. Ajuste o que muda nesta turma e salve.</p>`}${foto && arquivosDe(foto, foto.arquivos)}
<form class="folha pauta" method="post" action="/listas/${l.id}" data-montar data-avisar><input type="hidden" name="antes" value="${versaoDaLista(l)}">${itensComPreco(l.itens, 'Tirar da lista')}
<datalist id="produtos">${Object.values(precos).map((v) => html`<option value="${v.nome}"></option>`)}</datalist>
<div class="campo"><label for="extra">Acrescentar itens</label><p class="nota" id="extra-dica">Um por linha.</p><textarea id="extra" name="extra" rows="2" maxlength="2000" aria-describedby="extra-dica"></textarea></div><div class="fixo"><div class="duas totais" data-totais hidden><p>Econômico<strong></strong></p><p>Completo<strong></strong></p></div><div class="acoes"><button>Salvar lista</button></div></div></form>
<div class="folha"><h2>Link desta turma</h2><p>Mande para a escola ou para o grupo de pais. Ele abre direto nesta lista.</p>${copiar(conviteDaTurma(loja, { nome: `${l.turma}, ${l.escola}`, link }), 'Copiar mensagem', 'Mensagem pronta')}<div class="acoes">${externo(link, 'Ver o que a família vê', 'botao claro')}</div></div>
<details class="folha" ${erroDaCopia && 'open'}><summary>Usar em outra turma</summary><form method="post" action="/listas/${l.id}/copiar"><p class="nota">Copia os itens para uma turma nova. Depois é só mudar o que for diferente.</p>${alerta(erroDaCopia)}${campo('escola', 'Escola', { value: v.escola ?? l.escola, max: 80 })}${campo('turma', 'Turma nova', { value: v.turma, max: 80 })}<button class="claro">Copiar lista</button></form></details>
<form method="post" action="/listas/${l.id}/apagar" data-confirmar="Apagar esta lista? Os preços continuam guardados."><button class="fino perigo">Apagar lista</button></form>`,
  });
};

/** A planilha do sistema da loja, antes de guardar. Quem cola vê de onde veio cada preço e corrige o que estiver trocado. */
export function conferirTabela({ config, loja, lido, faltam, colado, precos, nasListas }) {
  const { grupos, outros, colunas, erros, lidas } = lido; const achados = faltam.filter((i) => i.de.length); const sem = faltam.filter((i) => !i.de.length); const algum = grupos.length + achados.length; const origem = (d) => `${d.nome}: ${[d.eco, d.comp].filter((v) => v !== null).map(semSimbolo).join(' / ')}`;
  const escolher = (nome, rotulo, atual, vazio) => html`<div class="campo"><label for="${nome}">${rotulo}</label><select id="${nome}" name="${nome}">${vazio && html`<option value="">Não tem</option>`}${colunas.opcoes.map((o) => html`<option value="${o.c}" ${o.c === atual && 'selected'}>${o.titulo}${o.exemplo && ` (${o.exemplo})`}</option>`)}</select></div>`;
  const guardadas = colunas && html`<input type="hidden" name="col_nome" value="${colunas.nome}"><input type="hidden" name="col_eco" value="${colunas.eco}"><input type="hidden" name="col_comp" value="${colunas.comp}">`;
  const linha = (g) => { const hoje = precos[g.codigo]; return html`<div class="precos"><span><strong>${g.nome}</strong>${nasListas.has(g.codigo) && html`<small class="na-lista">Está nas suas listas</small>`}<small>${g.de.slice(0, 4).map((d) => html`${origem(d)}<br>`)}${g.de.length > 4 && `e mais ${g.de.length - 4}`}${hoje && (hoje.eco ?? hoje.comp) != null && html`Hoje no site: ${[hoje.eco, hoje.comp].filter((v) => v != null).map(semSimbolo).join(' / ')}`}</small>${marcasDe(g)}<label class="acabou"><input type="checkbox" name="fora:${g.codigo}" value="1"> Não guardar<span class="so-leitor">, ${g.nome}</span></label></span>${doisPrecos(g.nome, g, `:${g.codigo}`)}</div>`; };
  return deLoja({
    config, loja, menu: '/precos', titulo: 'Conferir os preços | Tá na Lista',
    corpo: html`<p><a class="volta" href="/precos">Voltar aos preços</a></p>${topo(algum ? 'Confira antes de guardar' : 'Nenhum material reconhecido', `${n(algum, 'produto', 'produtos')} de material escolar em ${n(lidas, 'linha lida', 'linhas lidas')}. Nada foi guardado ainda.`)}
${colunas && html`<details class="folha" ${(!colunas.certeza || !algum) && 'open'}><summary>As colunas estão certas?</summary><form method="post" action="/precos/colar"><input type="hidden" name="colado" value="${colado}"><p class="nota">Use o preço de venda, não o de custo.</p>${escolher('col_nome', 'Nome do produto', colunas.nome)}${escolher('col_eco', 'Preço', colunas.eco)}${escolher('col_comp', 'Preço completo, se houver', colunas.comp, true)}<button class="claro">Ler de novo</button></form></details>`}
<form class="folha" method="post" action="/precos/colar" data-avisar><input type="hidden" name="colado" value="${colado}">${guardadas}
${algum > 0 && html`<p class="nota">Com várias marcas do mesmo produto, a mais barata virou o econômico, e a mais cara, o completo. Mude o que quiser.</p>${cabeca}`}
${achados.length > 0 && html`<h2>${n(achados.length, 'item das suas listas', 'itens das suas listas')} com outro nome na planilha</h2><p class="nota">O nome é parecido, mas não igual. Veja se é mesmo o produto.</p>${achados.map((g) => linha(g))}`}
${sem.length > 0 && html`<h2>${n(sem.length, 'item das suas listas', 'itens das suas listas')} fora da planilha</h2><p class="nota">Escreva o preço agora ou depois, em Listas.</p>${sem.map((i) => html`<div class="precos"><span><strong>${i.nome}</strong>${i.parecidos.length > 0 && html`<small>Parecidos na planilha:<br>${i.parecidos.map((d) => html`${origem(d)}<br>`)}</small>`}</span>${doisPrecos(i.nome, i, `:${i.codigo}`)}</div>`)}`}
${(faltam.length > 0 && grupos.length > 0) && html`<h2>${n(grupos.length, 'produto reconhecido', 'produtos reconhecidos')} pelo nome</h2>`}${grupos.map(linha)}
${outros.length > 0 && html`<details><summary>${n(outros.length, 'produto ficou', 'produtos ficaram')} de fora</summary><p class="nota">Não são material escolar, são caixas fechadas ou têm um nome que não reconhecemos.</p><ul class="simples">${outros.slice(0, 40).map((o) => html`<li>${origem(o)}</li>`)}</ul>${outros.length > 40 && html`<p class="nota">E mais ${outros.length - 40}.</p>`}<label class="chave"><input type="checkbox" name="outros" value="1"> Guardar estes também, com o nome da planilha</label></details>`}
${erros.length > 0 && html`<p class="nota">${n(erros.length, 'linha não tinha', 'linhas não tinham')} nome e preço, e não ${erros.length === 1 ? 'entrou' : 'entraram'}.</p>`}
${(algum > 0 || outros.length > 0 || sem.length > 0) && html`<div class="acoes fixo"><button name="acao" value="guardar">Guardar os preços</button></div>`}</form>`,
  });
}

export const marcas = ({ config, loja, precos }) => { const com = Object.entries(precos).filter(([, v]) => v.eco !== null || v.comp !== null); return deLoja({
  config, loja, menu: '/precos', titulo: 'Marcas | Tá na Lista',
  corpo: html`<p><a class="volta" href="/precos">Voltar aos preços</a></p>${topo('Marca de cada preço', com.length ? 'Preencha só o que quiser. Sem marca, o orçamento mostra só o produto e o preço.' : 'Primeiro, coloque os preços.')}
${com.length > 0 && html`<form class="folha" method="post" action="/precos/marcas" data-avisar><div class="campo" data-busca hidden><label for="busca">Buscar item</label><input type="text" id="busca" autocomplete="off"></div>
${com.map(([c, v]) => html`<fieldset class="marca" data-nome="${v.nome}"><legend>${v.nome}</legend>${[['eco', 'Econômico'], ['comp', 'Completo']].filter(([o]) => v[o] !== null).map(([o, t]) => html`<label>${v.eco !== null && v.comp !== null ? `${t}, ${semSimbolo(v[o])}` : semSimbolo(v[o])}<input type="text" name="marca_${o}:${c}" value="${v.marcas?.[o]}" maxlength="40" autocomplete="off" aria-label="Marca, ${t}: ${v.nome}"></label>`)}</fieldset>`)}<div class="acoes fixo"><button>Salvar marcas</button></div></form>`}`,
}); };

export function tabelaDePrecos({ config, loja, precos, salvo, confira = 0, listas = 0, faltam = 0, nasListas = new Set(), erros = [], colado = '' }) {
  const emFalta = ([, v]) => v.falta; const todas = Object.entries(precos); const acabaram = todas.filter(emFalta).length;
  const linhas = [...todas.filter(emFalta), ...todas.filter((l) => !emFalta(l))]; const temUso = ([c, v]) => v.falta || v.eco !== null || v.comp !== null || nasListas.has(c);
  const [usados, outros] = [linhas.filter(temUso), linhas.filter((l) => !temUso(l))]; const linha = ([codigo, v]) => html`<div class="precos" data-nome="${v.nome}"><span><strong>${v.nome}</strong>${marcasDe(v)}<label class="acabou"><input type="checkbox" name="falta:${codigo}" value="1" ${v.falta && 'checked'}> Em falta<span class="so-leitor">, ${v.nome}</span></label></span>${doisPrecos(v.nome, v, `:${codigo}`)}</div>`; const com = linhas.filter(([, v]) => v.eco !== null || v.comp !== null).length;
  return deLoja({
    config, loja, menu: '/precos', titulo: 'Preços | Tá na Lista',
    corpo: html`${topo('Seus preços', `${com ? n(com, 'item tem preço', 'itens têm preço') : 'Nenhum preço ainda'}. Não precisa preencher tudo: o que você digitar em um orçamento fica guardado aqui.`)}
${naoEntendi(confira)}${salvo && html`<div class="aviso" role="status"><p>${confira ? 'O resto foi salvo.' : 'Preços salvos.'}${listas > 0 && (faltam ? ` Nas suas listas, ainda ${faltam === 1 ? 'falta 1 item' : `faltam ${faltam} itens`}.` : ' Todos os itens das suas listas têm preço.')}</p>${listas > 0 && html`<p><a href="${faltam ? '/listas/precos' : '/listas'}">${faltam ? 'Completar o que falta' : 'Ver as listas'}</a></p>`}</div>`}${acabaram > 0 && html`<p class="aviso">${n(acabaram, 'produto em falta fica', 'produtos em falta ficam')} fora dos orçamentos. Quando chegar, desmarque aqui.</p>`}${erros.length > 0 && html`<div class="aviso" role="alert"><p>Não entendemos ${n(erros.length, 'linha', 'linhas')}. As outras foram salvas.</p><ul class="simples">${erros.slice(0, 8).map((e) => html`<li>${e}</li>`)}</ul></div>`}
<details class="folha" ${colado && 'open'}><summary>Colar de uma planilha</summary><form method="post" action="/precos/colar"><label for="colado">Nome, preço econômico e preço completo</label><p class="nota" id="colado-dica">Pode colar a planilha do seu sistema inteira, com código, estoque e custo: você confere antes de guardar. Ou escreva um por linha. Exemplo: Estojo simples; 14,90; 49,90</p><textarea id="colado" name="colado" rows="6" required aria-describedby="colado-dica">${colado}</textarea><button>Ler a tabela</button></form></details>
${com > 0 && html`<details class="folha"><summary>Copiar a minha tabela</summary><p class="nota">Cole em uma planilha, ou guarde como cópia de segurança.</p>${copiar(escreverTabela(precos), 'Copiar', 'Nome, econômico e completo')}</details>`}
${com > 0 && html`<details class="folha"><summary>Dizer a marca de cada preço</summary><p class="nota">A família vê a marca de cada opção no orçamento, e a equipe sabe qual pegar.</p><div class="acoes"><a class="botao claro" href="/precos/marcas">Escrever as marcas</a></div></details>`}<form class="folha" method="post" action="/precos" data-avisar><div class="campo" data-busca hidden><label for="busca">Buscar item</label><input type="text" id="busca" autocomplete="off"></div><p class="nota">Acabou no estoque? Marque “Em falta” e salve. O produto sai dos próximos orçamentos, e a família fica sabendo.</p>${cabeca}
${usados.map(linha)}${outros.length > 0 && html`<details class="antigos" ${!usados.length && 'open'}><summary>${usados.length ? `Outros ${n(outros.length, 'produto', 'produtos')}, sem preço` : 'Todos os produtos'}</summary>${outros.map(linha)}</details>`}<div class="acoes fixo"><button>Salvar preços</button></div></form>`,
  });
}

const conviteDaTurma = (loja, { nome, link }) => `A lista de material (${nome}) já está na ${loja.nome}. Risque o que já tem em casa e receba o orçamento: ${link}`;
const convite = (config, loja, link) => `Já está com a lista de material? Escolha a escola ou mande a ${config.fotos ? 'foto' : 'lista'} para a ${loja.nome} e receba o orçamento: ${link}`;
export const divulgar = ({ config, loja, link }) => deLoja({
  config, loja, menu: '/divulgar', titulo: 'Divulgar | Tá na Lista',
  corpo: html`${topo('Faça as famílias chegarem', 'O link é seu e não muda.')}${fechada(loja, config.seasonEnd) && html`<p class="aviso">A sua página não está recebendo listas: <a href="/plano">o plano não está ativo</a>. Quem abre o link vê só o seu WhatsApp.</p>`}
<div class="folha"><h2>No WhatsApp</h2><p>Coloque no status, na mensagem automática e nos grupos.</p><div class="balao"><img src="/${cartaoDa(loja)}" alt="Imagem que aparece junto com o link" width="1200" height="630"><p>${loja.nome}</p></div>${copiar(`${convite(config, loja, link)}`, 'Copiar mensagem', 'Mensagem pronta')}<div class="acoes">${externo(`https://wa.me/?text=${encodeURIComponent(convite(config, loja, link))}`, 'Abrir o WhatsApp')}</div></div>
<div class="folha balcao"><div class="miniatura cor-${loja.cor}" aria-hidden="true"><b>Chegou com a lista da escola?</b><img src="/divulgar/qr.svg" alt="" width="96" height="96"></div><div><h2>No balcão</h2><p>Um cartaz de uma página com o seu QR Code, para o balcão e para a porta.</p></div><div class="acoes"><a class="botao" href="/divulgar/cartaz">Abrir o cartaz</a>${externo(`/l/${loja.slug}`, 'Ver o que a família vê', 'botao claro')}</div></div>`,
});
export const cartaz = ({ config, loja, link }) => pagina({
  config, loja, lado: 'loja cartaz', menu: '/divulgar', titulo: `Cartaz | ${loja.nome}`,
  corpo: html`<div class="imprimir"><button type="button" data-imprimir hidden>Imprimir</button></div><article class="poster cor-${loja.cor}">${logo(loja)}<p class="quem">${loja.nome}</p><h1>Chegou com a lista da escola?</h1><p class="lide">Aponte a câmera, escolha a escola ou mande a ${config.fotos ? 'foto' : 'lista'} e receba o orçamento.</p><img src="/divulgar/qr.svg" alt="QR Code para mandar a lista" width="320" height="320"><p class="endereco">${link.replace(/^https?:\/\//, '')}</p></article>`,
});

export const minhaLoja = ({ config, loja, erro, salvo }) => deLoja({
  config, loja, menu: '/loja', titulo: 'Minha loja | Tá na Lista',
  corpo: html`${topo('Minha loja', 'É assim que as famílias encontram você.')}${alerta(erro)}${salvo && html`<p class="aviso" role="status">Dados salvos.</p>`}
<form class="folha" method="post" action="/loja/aparencia" enctype="multipart/form-data" data-aparencia><h2>Cara da loja</h2><p>É assim que a página aparece para as famílias.</p>
<div class="previa cor-${loja.cor}" data-previa aria-hidden="true"><div class="casa">${logo(loja)}<strong>${loja.nome}</strong></div><div class="faixa-previa"><b>Escolha a escola e a turma</b></div><span>Pedir orçamento</span></div>
${escolherCor(loja.cor)}
<div class="campo"><label for="logo">Logotipo (opcional)</label><p class="nota" id="logo-dica">JPG, PNG ou WebP. Fundo branco ou transparente fica melhor.</p><input type="file" id="logo" name="logo" accept="image/png,image/jpeg,image/webp" aria-describedby="logo-dica"></div>${loja.logo > 0 && html`<label class="chave"><input type="checkbox" name="sem_logo" value="1"> Tirar o logotipo atual</label>`}
<div class="acoes"><button>Salvar a cara da loja</button>${externo(`/l/${loja.slug}`, 'Ver a página', 'botao claro')}</div></form>
<form class="folha" method="post" action="/loja"><h2>Dados da loja</h2>${campo('nome', 'Nome da papelaria', { value: loja.nome, autocomplete: 'organization', max: 60 })}${campo('whatsapp', 'WhatsApp da loja, com DDD', { value: fone(loja.whatsapp), type: 'tel', autocomplete: 'tel-national', max: 25 })}${campo('endereco', 'Endereço para retirada (opcional)', { value: loja.endereco, opcional: true, max: 160 })}${campo('horario', 'Horário de funcionamento (opcional)', { value: loja.horario, opcional: true, max: 120, dica: 'Exemplo: segunda a sexta, 9h às 18h; sábado, 9h às 13h' })}<button>Salvar dados</button></form>
<details class="folha"><summary>Pôr o Tá na Lista na tela do celular</summary><p><b>Android:</b> no Chrome, abra o menu de três pontos e toque em Adicionar à tela inicial.</p><p><b>iPhone:</b> no Safari, toque em Compartilhar e em Adicionar à Tela de Início.</p><p class="nota">O ícone abre direto nos pedidos. No primeiro uso, pode pedir a senha de novo.</p></details>
${!loja.montagem && Boolean(loja.ajuda) && html`<form class="folha" id="acesso" method="post" action="/loja/ajuda"><h2>Acesso para cadastrar</h2><p>Em ${dia(loja.ajuda)}, você pediu o cadastro das listas. Até encerrar, nós podemos entrar na sua conta.</p><button class="claro" name="acao" value="encerrar">Encerrar o acesso</button></form>`}
${!loja.montagem && html`<details class="folha"><summary>Trocar a senha</summary><form method="post" action="/loja/senha"><p class="nota">Alguém da equipe saiu? Ao trocar, os outros aparelhos saem da conta.</p>${campo('atual', 'Senha atual', { type: 'password', autocomplete: 'current-password', max: 200 })}${campo('nova', 'Senha nova', { type: 'password', autocomplete: 'new-password', min: 10, max: 200, dica: SENHA })}<button class="claro">Trocar a senha</button></form></details>`}
<form class="folha" method="post" action="/sair"><h2>Sair</h2><p>${loja.montagem ? 'Você está montando esta loja. Ao sair, volta para a administração.' : `Você está na conta ${loja.email}.`}</p><button class="claro">Sair da conta</button></form>
${!loja.montagem && html`<form class="folha" method="post" action="/loja/apagar" data-confirmar="Apagar a conta, os preços e todos os pedidos? Não dá para desfazer."><h2>Apagar a conta</h2><p>Remove os preços, os pedidos e as fotos. Os links enviados deixam de funcionar.</p>${campo('senha', 'Sua senha', { type: 'password', autocomplete: 'current-password', max: 200 })}<button class="claro perigo">Apagar conta</button></form>`}`,
});

export function plano({ config, loja, payment, link, podePagar, erro }) {
  const cartao = payment ? payment.id.startsWith('cs_') : Boolean(config.stripeKey);
  const imagem = payment && /^(?:data:image\/png;base64,)?([A-Za-z0-9+/=]+)$/.exec(payment.qr_image)?.[1];
  return deLoja({
    config, loja, menu: '/plano', atualizar: Boolean(payment), titulo: 'Plano | Tá na Lista',
    corpo: html`${topo(payment ? `Pague ${reais(payment.amount)} com ${cartao ? 'cartão' : 'Pix'}` : 'Plano da temporada', situacao(loja, config))}${alerta(erro)}<div class="folha">
${payment ? html`<div data-aguardar="/plano/status" data-etapa="PENDING">${cartao ? html`<img class="qr" src="data:image/svg+xml;base64,${Buffer.from(renderSVG(link, { ecc: 'M', border: 2 })).toString('base64')}" alt="QR Code da página de pagamento. Se preferir, use o botão abaixo." width="240" height="240"><p>Aponte a câmera do celular de quem vai pagar ou abra aqui mesmo. O pagamento é na página da Stripe, e nós não vemos o número do cartão.</p><p>${externo(link, 'Abrir a página de pagamento')}</p>${copiar(link, 'Copiar link', 'Link de pagamento')}` : html`${imagem && html`<img class="qr" src="data:image/png;base64,${imagem}" alt="QR Code do Pix. Se preferir, use o código abaixo." width="240" height="240">`}<p>Copie o código e cole no app do seu banco, em Pix copia e cola.</p>${copiar(payment.br_code, 'Copiar código Pix', 'Código Pix')}`}<p role="status">Esperando o pagamento. Esta página atualiza sozinha.</p></div>`
    : html`<p class="preco">${reais(config.priceCents)}</p><p>Um pagamento único, válido até ${dia(config.seasonEnd)}. Inclui o cadastro de até ${n(config.listasDoPacote, 'lista de escola', 'listas de escolas')}, dos seus preços e orçamentos sem limite.${config.fotos && html` São até ${n(config.leiturasPlano, 'leitura de foto', 'leituras de foto')}.`}</p>${config.fotos && html`<p class="nota">${n(loja.leituras, 'leitura usada', 'leituras usadas')} de ${pago(loja) ? config.leiturasPlano : config.leiturasTeste}.</p>`}
${pago(loja) ? html`<p class="aviso">Está tudo pago. Boas vendas!</p>` : podePagar ? html`<form method="post" action="/plano/pagar"><button>Pagar com ${cartao ? 'cartão' : 'Pix'}</button></form>` : html`<p class="aviso">Para ativar o plano, fale com a gente. As suas listas, os preços e os pedidos continuam guardados.</p><div class="acoes">${falarConosco(config, `Oi! Sou da ${loja.nome} e quero ativar o plano da temporada no Tá na Lista.`)}</div>`}`}</div>${!payment && pago(loja) && cadastroPorNos(config, loja)}`,
  });
}

/* ---------- Conta, administração e textos ---------- */
const simples = (p) => pagina({ ...p, corpo: html`<div class="coluna texto">${p.corpo}</div>` });
const SENHA = 'Pelo menos 10 caracteres. Pode ser uma frase curta.';
export const criarConta = ({ config, erro, v = {} }) => simples({
  config, noindex: false, titulo: 'Criar conta | Tá na Lista', descricao: 'Crie a conta da sua papelaria e teste o orçamento de listas escolares de graça, sem cartão.',
  corpo: html`<h1>Crie a conta da sua papelaria</h1><p>${ENVIOS_TESTE} orçamentos grátis, sem cartão. Depois de criar, é só pedir, e nós cadastramos a primeira lista para você.</p>${alerta(erro)}<form method="post" action="/criar-conta">${Object.hasOwn(CORES, v.cor ?? '') && html`<input type="hidden" name="cor" value="${v.cor}">`}
${campo('nome', 'Nome da papelaria', { value: v.nome, autocomplete: 'organization', max: 60 })}${campo('whatsapp', 'WhatsApp da loja, com DDD', { value: v.whatsapp, type: 'tel', autocomplete: 'tel-national', max: 25, dica: 'As famílias falam com você por ele.' })}${campo('endereco', 'Endereço para retirada (opcional)', { value: v.endereco, opcional: true, max: 160 })}${campo('email', 'E-mail para entrar', { type: 'email', value: v.email, autocomplete: 'email' })}${campo('senha', 'Senha', { type: 'password', autocomplete: 'new-password', min: 10, max: 200, dica: SENHA })}
<p class="nota">Ao criar a conta, você concorda com os <a href="/termos">termos</a> e a <a href="/privacidade">privacidade</a>.</p><button>Criar conta</button></form><p>Já tem conta? <a href="/entrar">Entrar</a></p>`,
});
export const entrar = ({ config, erro, email = '' }) => simples({
  config, titulo: 'Entrar | Tá na Lista',
  corpo: html`<h1>Entrar</h1>${alerta(erro)}<form method="post" action="/entrar">${campo('email', 'E-mail', { type: 'email', value: email, autocomplete: 'email' })}${campo('senha', 'Senha', { type: 'password', autocomplete: 'current-password', max: 200 })}<button>Entrar</button></form>
<p>Esqueceu a senha? ${config.contactWhatsapp ? html`${externo(zap(config.contactWhatsapp, 'Oi! Esqueci a senha da minha conta no Tá na Lista.'), 'Chame no WhatsApp', '')}` : config.contactEmail ? html`Escreva para <a href="mailto:${config.contactEmail}">${config.contactEmail}</a>` : 'Fale com a gente'} ${config.contactWhatsapp ? 'e diga qual é o e-mail da conta.' : 'usando o e-mail da conta.'}</p><p>Ainda não tem conta? <a href="/criar-conta">Criar conta</a></p>`,
});
export const novaSenha = ({ config, token, loja, email, erro }) => simples({
  config, titulo: 'Nova senha | Tá na Lista',
  corpo: html`${loja.montagem ? html`<h1>${loja.nome} está pronta</h1><p>Crie a sua senha. A partir daí, só você entra na conta.</p>` : html`<h1>Criar nova senha</h1>`}${alerta(erro)}<form method="post" action="/redefinir/${token}">${loja.montagem ? campo('email', 'E-mail para entrar', { type: 'email', value: email, autocomplete: 'email' }) : ''}${campo('senha', 'Nova senha', { type: 'password', autocomplete: 'new-password', min: 10, max: 200, dica: SENHA })}${loja.montagem ? html`<p class="nota">Ao criar a senha, você concorda com os <a href="/termos">termos</a> e a <a href="/privacidade">privacidade</a>.</p>` : ''}<button>Salvar senha</button></form>`,
});
export const recado = ({ config, titulo, texto, codigo, volta = '/', rotulo = 'Ir para o início' }) => simples({ config, titulo, corpo: html`<h1>${titulo}</h1><p>${texto}</p>${codigo && copiar(codigo, 'Copiar link', 'Link')}${volta && html`<p><a class="botao" href="${volta}">${rotulo}</a></p>`}` });

/* ----- Administração ----- */
const daAdmin = (p) => pagina({ lado: 'loja', daAdmin: true, ...p, corpo: html`<div class="coluna">${p.corpo}</div>` });
/** O caminho de uma montagem, na ordem em que o trabalho acontece. Cada passo abre a loja na tela certa. */
function montagem({ config, loja, faltam, temGuardadas }) {
  return [
    { nome: 'Listas das escolas', feito: loja.listas > 0, falta: 'Cadastrar as listas', texto: `${n(loja.listas, 'cadastrada', 'cadastradas')}. O pacote tem até ${config.listasDoPacote}.${loja.listas || !temGuardadas ? '' : ' Dá para trazer as guardadas, logo abaixo.'}`, para: '/listas', acao: loja.listas ? 'Abrir as listas' : 'Cadastrar listas' },
    { nome: 'Preços', feito: loja.listas > 0 && !faltam, falta: loja.listas ? `${n(faltam, 'item', 'itens')} sem preço` : 'Preencher os preços', texto: !loja.listas ? 'Ficam para depois das listas.' : faltam ? `${n(faltam, 'item das listas está', 'itens das listas estão')} sem preço.` : 'As listas têm todos os preços.', para: faltam ? '/listas/precos' : '/precos', acao: faltam ? 'Preencher preços' : 'Abrir os preços' },
    { nome: 'Resposta na hora', feito: Boolean(loja.na_hora), falta: 'Ligar a resposta na hora', texto: loja.na_hora ? 'Ligada. A família recebe o orçamento assim que pede.' : 'Ligue antes de mostrar: é ela que faz o orçamento sair sozinho.', para: '/listas#na-hora', acao: loja.na_hora ? 'Ver em Listas' : 'Ligar em Listas' },
    { nome: 'Cara da loja', feito: loja.logo > 0 || loja.cor !== 'azul' || Boolean(loja.horario), falta: 'Pôr logotipo, cor e horário', texto: 'Logotipo, cor e horário.', para: '/loja', acao: 'Abrir a loja' },
    { nome: 'Pagamento', feito: pago(loja), falta: 'Receber o pagamento', texto: pago(loja) ? `Plano ativo até ${dia(loja.pago_ate)}.` : `${reais(config.priceCents)}, uma vez só.`, para: '/plano', acao: 'Abrir a cobrança' },
  ];
}
const comoEsta = (l) => (pago(l) ? `Plano ativo até ${dia(l.pago_ate)}` : l.pago_ate ? 'Plano terminado' : l.envios ? `No teste, ${l.envios === 1 ? 'resta' : 'restam'} ${n(l.envios, 'orçamento', 'orçamentos')}` : 'Usou todo o teste');
export function admin({ config, lojas, receita, acervo, erro, v = {} }) {
  const [montando, pediram, entregues] = [lojas.filter((l) => l.montagem), lojas.filter((l) => !l.montagem && l.ajuda).sort((a, b) => a.ajuda - b.ajuda), lojas.filter((l) => !l.montagem && !l.ajuda)];
  const ficha = (l, classe, texto, acao) => html`<li data-nome="${l.nome} ${temEmail(l) && l.email} ${l.whatsapp}"><a class="${classe}" href="/admin/${l.id}"><b>${l.nome}</b>${texto}${acao && html`<strong>${acao}</strong>`}</a></li>`;
  return daAdmin({
    config, menu: '/admin', titulo: 'Administração | Tá na Lista',
    corpo: html`${topo('Papelarias', lojas.length ? `${n(lojas.length, 'conta', 'contas')}, ${lojas.filter((l) => pago(l)).length} com plano ativo. Recebido pelo site: ${reais(receita.total)}, antes de taxas.` : 'Cadastre a primeira papelaria e monte a loja dela.')}${alerta(erro)}
<details class="folha" ${(erro || !lojas.length) && 'open'}><summary>Montar uma papelaria nova</summary><p class="nota">Você cadastra as listas e os preços. No fim, a papelaria cria a senha dela, e o seu acesso acaba.</p><form method="post" action="/admin/nova">${campo('nome', 'Nome da papelaria', { value: v.nome, max: 60 })}${campo('whatsapp', 'WhatsApp da loja, com DDD', { value: v.whatsapp, type: 'tel', max: 25 })}${campo('endereco', 'Endereço para retirada (opcional)', { value: v.endereco, opcional: true, max: 160 })}${campo('email', 'E-mail da papelaria (opcional)', { value: v.email, type: 'email', opcional: true, dica: 'Sem ele, a própria papelaria escreve ao criar a senha.' })}<button>Criar e montar</button></form></details>
${lojas.length > 6 && html`<div class="campo" data-busca hidden><label for="busca">Buscar papelaria</label><input type="text" id="busca" autocomplete="off"></div>`}
${pediram.length > 0 && html`<h2 class="outra">Pediram o cadastro <span class="conta">${pediram.length}</span></h2><ul class="fichas">${pediram.map((l) => ficha(l, 'orcar', html`<span>Pediu em ${dia(l.ajuda)}</span><small>${n(l.listas, 'lista', 'listas')}${l.faltam > 0 && `, ${n(l.faltam, 'item', 'itens')} sem preço`}</small>`, 'Cadastrar'))}</ul>`}
${montando.length > 0 && html`<h2 class="outra">Em montagem <span class="conta">${montando.length}</span></h2><ul class="fichas">${montando.map((l) => {
    const passos = montagem({ config, loja: l, faltam: l.faltam }); const proximo = passos.find((p) => !p.feito);
    return ficha(l, 'orcar', html`<span>${proximo ? `Agora: ${proximo.falta.charAt(0).toLowerCase()}${proximo.falta.slice(1)}` : 'Pronta para entregar'}</span><small>${passos.filter((p) => p.feito).length} de ${passos.length} etapas</small>`, proximo ? 'Continuar' : 'Entregar');
  })}</ul>`}
${entregues.length > 0 && html`<h2 class="outra">Com a papelaria</h2><ul class="fichas">${entregues.map((l) => ficha(l, '', html`<span>${comoEsta(l)}</span><small>${l.listas ? l.pedidos ? `${n(l.pedidos, 'pedido recebido', 'pedidos recebidos')}, o último em ${dia(l.ultimo)}` : `${n(l.listas, 'lista', 'listas')}, nenhum pedido ainda` : 'Ainda não cadastrou lista'}</small>`))}</ul>`}
<div class="folha depois"><h2>Listas guardadas</h2><p>${acervo ? `${n(acervo, 'lista pronta', 'listas prontas')} para usar em qualquer papelaria que você montar.` : 'Toda lista que você cadastrar em uma montagem fica guardada para a próxima papelaria.'}</p><div class="acoes"><a class="botao claro" href="/admin/listas">Abrir as listas guardadas</a></div></div>
<div class="folha"><h2>Cópia dos dados</h2><p>Baixe toda semana e guarde em lugar seguro: ela tem dados de famílias e de lojas.</p><div class="acoes"><a class="botao claro" href="/admin/copia" download>Baixar uma cópia</a></div></div>`,
  });
}

export function adminLoja({ config, loja, faltam, acervo, link, trazidas, podeLiberar }) {
  const aberta = Boolean(loja.montagem || loja.ajuda);
  const passos = montagem({ config, loja, faltam, temGuardadas: acervo.some((l) => !l.jaTem) }); const vez = passos.findIndex((p) => !p.feito);
  const abrirEm = (p, classe) => html`<form method="post" action="/admin/${loja.id}/montar"><input type="hidden" name="para" value="${p.para}"><button class="${classe}">${p.acao}</button></form>`;
  const senha = (texto, classe) => html`<form method="post" action="/admin/${loja.id}/redefinir"><button class="${classe}">${texto}</button></form>`;
  const novas = acervo.filter((l) => !l.jaTem); const mostrar = `Oi! A página da ${loja.nome} já pode ser vista: ${link}\nEscolha uma escola e faça um pedido de teste, como se fosse uma família. O que você mudaria?`;
  return daAdmin({
    config, menu: '/admin', titulo: `${loja.nome} | Administração`,
    corpo: html`<p><a class="volta" href="/admin">Voltar às papelarias</a></p>${topo(loja.nome, loja.montagem ? vez < 0 ? 'Tudo pronto para entregar.' : `${passos.filter((p) => p.feito).length} de ${passos.length} etapas prontas.` : `${comoEsta(loja)}.`)}
${aberta ? html`${trazidas > 0 && html`<p class="aviso" role="status">${n(trazidas, 'lista entrou', 'listas entraram')} na loja. Confira os itens com a papelaria.</p>`}<div class="folha"><h2>${loja.montagem ? 'Montagem' : `Pediu o cadastro em ${dia(loja.ajuda)}`}</h2>${!loja.montagem && html`<p>O prazo da primeira lista conta de quando você recebe a lista e os preços.</p>`}<ol class="passos">${passos.map((p, x) => html`<li class="${p.feito ? 'pronto' : x === vez && 'vez'}"><div><h3>${p.nome}${p.feito && html`<span class="so-leitor">, feito</span>`}</h3><p>${p.texto}</p>${abrirEm(p, x === vez ? '' : 'fino')}</div></li>`)}<li class="${vez < 0 && 'vez'}"><div><h3>Entrega</h3>${loja.montagem ? html`<p>A papelaria cria a senha, e o seu acesso acaba.</p>${senha('Criar link de entrega', vez < 0 ? '' : 'fino')}` : html`<p>Terminou? Encerre o seu acesso e avise a papelaria.</p><form method="post" action="/admin/${loja.id}/terminei" data-confirmar="Encerrar o seu acesso a esta conta?"><button class="fino">Encerrar o acesso</button></form>`}</div></li></ol></div>
${novas.length > 0 && html`<form class="folha" method="post" action="/admin/${loja.id}/listas"><h2>Trazer listas guardadas</h2><p>Marque as escolas que os clientes desta loja procuram. Vão só os itens, sem preço.</p><div class="trazer">${porEscola(novas).map(([escola, turmas]) => html`<label class="chave"><input type="checkbox" name="escola" value="${escola}"><span>${escola}<small>${n(turmas.length, 'turma', 'turmas')}: ${turmas.map((t) => t.turma).join(', ')}</small></span></label>`)}</div><button>Trazer para a loja</button></form>`}
${loja.listas > 0 && html`<div class="folha"><h2>Mostrar para a papelaria</h2>${balao(mostrar)}<div class="acoes">${externo(zap(loja.whatsapp, mostrar), 'Enviar no WhatsApp')}${externo(`/l/${loja.slug}`, 'Ver a página', 'botao claro')}</div></div>`}`
    : ''}${!loja.montagem && html`<div class="folha"><h2>Uso</h2><p>${n(loja.listas, 'lista de escola', 'listas de escolas')}. ${n(loja.pedidos, 'pedido recebido', 'pedidos recebidos')}, ${n(loja.confirmados, 'confirmado', 'confirmados')}.</p>${loja.ultimo && html`<p>Último pedido em ${dia(loja.ultimo)}.</p>`}<div class="acoes">${externo(`/l/${loja.slug}`, 'Ver a página', 'botao claro')}</div></div>
<div class="folha"><h2>Esqueceu a senha?</h2><p>O link vai só para o e-mail da conta: ${loja.email}.</p>${senha('Criar link de nova senha', 'claro')}</div>`}
<div class="folha"><h2>Contato</h2><p>${externo(`https://wa.me/55${loja.whatsapp}`, fone(loja.whatsapp), '')}</p><p>${temEmail(loja) ? loja.email : 'E-mail ainda não informado'}</p>${loja.endereco && html`<p>${loja.endereco}</p>`}<p class="nota">Conta criada em ${dia(loja.criado_em)}.${loja.leituras > 0 && ` ${n(loja.leituras, 'leitura de foto', 'leituras de foto')}, ${n(loja.tokens_entrada, 'token', 'tokens')} de entrada e ${loja.tokens_saida.toLocaleString('pt-BR')} de saída.`}</p></div>
${pago(loja) ? !loja.pagamentos && html`<form class="folha" method="post" action="/admin/${loja.id}/plano" data-confirmar="Voltar esta papelaria para o teste grátis?"><h2>Plano liberado por você</h2><p>Não houve pagamento pelo site.</p><button class="claro" name="acao" value="tirar">Voltar para o teste</button></form>`
    : podeLiberar && html`<form class="folha" method="post" action="/admin/${loja.id}/plano" data-confirmar="Liberar o plano desta papelaria até ${dia(config.seasonEnd)}?"><h2>Pagou por fora?</h2><p>Libera o plano até ${dia(config.seasonEnd)}. Não conta como recebido pelo site.</p><button class="claro" name="acao" value="liberar">Liberar o plano</button></form>`}
${loja.montagem && !pago(loja) ? html`<form method="post" action="/admin/${loja.id}/apagar" data-confirmar="Apagar esta loja, com as listas, os preços e os pedidos? Não dá para desfazer."><button class="fino perigo">Apagar esta loja</button></form>` : ''}`,
  });
}
export function linkDeSenha({ config, loja, link, dias }) {
  const entrega = `Oi! A página da ${loja.nome} está pronta. Crie a sua senha neste link: ${link}\nEle vale por ${dias} dias e funciona uma vez. Depois disso, só você entra na conta.`;
  return daAdmin({
    config, menu: '/admin', titulo: 'Link de senha | Administração',
    corpo: html`<p><a class="volta" href="/admin/${loja.id}">Voltar para ${loja.nome}</a></p>${loja.montagem ? html`${topo('Link de entrega', 'Quem abrir este link fica com a conta. Mande só para a pessoa responsável.')}<div class="folha">${copiar(entrega, 'Copiar mensagem', 'Mensagem')}<div class="acoes">${externo(zap(loja.whatsapp, entrega), 'Enviar no WhatsApp')}</div></div>`
    : html`${topo('Link de nova senha', `Envie só para ${loja.email}. Vale por 24 horas e funciona uma vez.`)}<div class="folha">${copiar(link, 'Copiar link', 'Link')}</div>`}`,
  });
}
export const acervo = ({ config, listas, erros = [], salvas = 0 }) => daAdmin({
  config, menu: '/admin/listas', titulo: 'Listas guardadas | Administração',
  corpo: html`${topo('Listas guardadas', listas.length ? `${n(listas.length, 'lista', 'listas')} de ${n(porEscola(listas).length, 'escola', 'escolas')}, sem preço. Leve para qualquer loja em montagem.` : 'O que você cadastrar em uma montagem aparece aqui sozinho. Também dá para colar antes das visitas.')}
${erros.length > 0 && html`<div class="aviso" role="alert"><p>${salvas > 0 && `${n(salvas, 'lista foi salva', 'listas foram salvas')}. `}Confira:</p><ul class="simples">${erros.slice(0, 8).map((e) => html`<li>${e}</li>`)}</ul></div>`}
<details class="folha" ${(!listas.length || erros.length > 0) && 'open'}><summary>Guardar listas novas</summary><form method="post" action="/admin/listas">${doPdf('varias', true)}<label for="varias">Listas</label><p class="nota" id="varias-dica">Comece cada lista com uma linha assim: # Escola | Turma. A mesma escola e turma substitui a anterior.</p><textarea id="varias" name="varias" rows="8" required aria-describedby="varias-dica" placeholder="# Colégio Exemplo | 4º ano&#10;2 cadernos universitários&#10;1 tesoura sem ponta"></textarea><button>Guardar listas</button></form></details>
${porEscola(listas).length > 6 && html`<div class="campo" data-busca hidden><label for="busca">Buscar a escola</label><input type="text" id="busca" autocomplete="off"></div>`}
${porEscola(listas).map(([escola, turmas]) => html`<div class="divisoria" data-nome="${escola}"><details><summary>${escola}<small>${n(turmas.length, 'turma', 'turmas')}</small></summary><div class="guardada">${turmas.map((l) => html`<h2>${l.turma}</h2><ul class="simples">${l.itens.map((i) => html`<li>${i.qtd} × ${i.nome}</li>`)}</ul>`)}<form method="post" action="/admin/listas/tirar" data-confirmar="Tirar as listas desta escola daqui? As lojas que já receberam não mudam."><input type="hidden" name="escola" value="${escola}"><button class="fino perigo">Tirar esta escola</button></form></div></details></div>`)}
${listas.length > 0 && html`<details class="folha"><summary>Copiar todas em texto</summary>${copiar(escreverListas(listas), 'Copiar', 'Listas em texto')}</details>`}`,
});

const dono = (config) => config.sellerName || 'a pessoa responsável pelo Tá na Lista';
const contatoDe = (config) => (config.contactWhatsapp && !config.contactEmail ? `pelo WhatsApp ${fone(config.contactWhatsapp)}` : config.contactEmail ? `pelo e-mail ${config.contactEmail}` : 'pelo contato no rodapé');
export const privacidade = (config) => simples({
  config, noindex: false, titulo: 'Privacidade | Tá na Lista', descricao: 'Quais dados da papelaria e da família o Tá na Lista guarda, para que servem e quando são apagados.',
  corpo: html`<h1>Privacidade</h1><p>Quem cuida dos seus dados é ${dono(config)}. Fale com a gente ${contatoDe(config)}.</p>
<h2>Se você mandou uma lista ou foi atendido no balcão</h2><ul><li>Guardamos ${config.fotos && 'a foto, '}os itens, o seu nome e o seu WhatsApp, para a papelaria escolhida montar o orçamento.</li>${config.fotos && html`<li>A foto ou o PDF é lido por inteligência artificial da Anthropic, uma empresa dos Estados Unidos, que pode guardar o conteúdo por até 30 dias por segurança.</li>`}<li>Não precisamos do nome da criança. Se ele aparecer na foto, cubra antes de mandar.</li><li>Quem tem o link do pedido consegue ver o pedido. Compartilhe só com quem precisa.</li></ul>
<h2>Se você é papelaria</h2><p>Guardamos nome, logotipo, WhatsApp, endereço, horário, e-mail, preços, um resumo da senha que não permite descobri-la e a situação de cada pagamento, processado ${config.stripeKey ? 'pela Stripe. O número do cartão fica só com ela' : config.abacatePayKey ? 'pela AbacatePay' : 'por uma empresa de pagamentos'}. Se você contratou a montagem, entramos na sua conta para cadastrar as listas e os preços. Esse acesso acaba quando você cria a sua senha ou, se a conta já era sua, quando você encerra o acesso em Loja. As listas de escola que nós cadastramos podem servir para montar outras papelarias; os seus preços, não.</p>
<h2>Por quanto tempo</h2><p>Listas que não viraram pedido são apagadas em ${RASCUNHO_DIAS} dias. Pedidos e fotos são apagados em ${GUARDAR_DIAS} dias. Até confirmar, a família pode apagar a lista na própria página. A papelaria pode apagar a conta quando quiser. O registro dos pagamentos continua, sem ligação com a conta.</p>
<p>Usamos um único cookie, para manter a papelaria na conta. O endereço IP fica só na memória do servidor, por até uma hora, para evitar abuso. O celular da família lembra as listas que ela abriu, só naquele aparelho, para ela voltar ao pedido.</p>
<h2>Seus direitos</h2><p>Você pode pedir acesso, correção ou exclusão dos seus dados ${contatoDe(config)}.</p>`,
});
export const termos = (config) => simples({
  config, noindex: false, titulo: 'Termos | Tá na Lista', descricao: 'O que está incluído no Tá na Lista, como funcionam o teste, o pagamento único e a desistência em 7 dias.',
  corpo: html`<h1>Termos de uso</h1><p>O serviço é oferecido por ${dono(config)}.</p>
<h2>O que o Tá na Lista faz</h2><p>${config.fotos ? 'Lê listas de material escolar' : 'Organiza listas de material escolar'} e ajuda a papelaria a montar e enviar orçamentos. O reconhecimento dos itens é automático e pode errar: a família e a papelaria precisam conferir.</p>
<h2>O que cabe à papelaria</h2><ul><li>Conferir itens, preços e estoque, inclusive do que nós cadastramos, e cumprir o orçamento durante a validade.</li><li>Manter os preços e os produtos em falta em dia se ligar a resposta na hora, porque o orçamento sai sem revisão.</li><li>Usar os dados das famílias só para atender o pedido.</li><li>Receber o pagamento, emitir a nota e cuidar de trocas.</li></ul>
<h2>Aviso de uso coletivo</h2><p>O aviso sobre itens de uso coletivo é uma orientação geral, baseada na Lei 12.886/2013 e em listas dos Procons. Não é parecer jurídico.</p>
<h2>Pagamento</h2><p>Um pagamento de ${reais(config.priceCents)} vale até ${dia(config.seasonEnd)}, com o cadastro de até ${n(config.listasDoPacote, 'lista de escola', 'listas de escolas')}, feito por nós com o que você enviar${config.fotos && `, e até ${n(config.leiturasPlano, 'leitura de foto', 'leituras de foto')}`}. Não há renovação automática.</p>
<h2>Cancelamento</h2><p>Você pode desistir em até 7 dias após o pagamento e receber o valor de volta. Peça ${contatoDe(config)}.</p>`,
});
