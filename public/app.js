import { centavos, precoValido, reais } from './logica.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

for (const f of $$('[data-confirmar]')) f.addEventListener('submit', (e) => { if (!confirm(f.dataset.confirmar)) e.preventDefault(); });
for (const b of $$('[data-imprimir]')) { b.hidden = false; b.addEventListener('click', () => print()); }
for (const b of $$('[data-copiar]')) {
  b.hidden = false;
  const texto = b.textContent;
  b.addEventListener('click', async () => {
    const campo = $(`#${b.dataset.copiar}`);
    try { await navigator.clipboard.writeText(campo.value); b.textContent = 'Copiado'; } catch { campo.select(); b.textContent = 'Texto selecionado: copie'; }
    setTimeout(() => { b.textContent = texto; }, 2500);
  });
}
// Um toque a mais não pode mandar o formulário duas vezes. O adiamento mantém o valor do botão no envio.
for (const f of $$('form[method=post]')) f.addEventListener('submit', (e) => setTimeout(() => {
  if (e.defaultPrevented) return;
  for (const b of $$('button:not([type=button])', f)) b.disabled = true;
  if (f.dataset.enviando) e.submitter.textContent = f.dataset.enviando;
}));
// Enter na quantidade termina de digitar o número. O pedido só vai pelo nome, pelo WhatsApp ou pelo botão.
for (const f of $$('[data-rascunho]')) f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[type=number]')) { e.preventDefault(); e.target.blur(); } });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

// Página que respondeu a um envio: recarregar abre a página de novo, em vez de repetir o envio.
// A página de uma loja chamada “Nova” ou “Lista” fica como está.
if (!/^\/l\/[^/]+$/.test(location.pathname)) history.replaceState(null, '', location.pathname.replace(/\/(pedir|confirmar|enviar|separar|guardar|colar|copiar|foto|lista|pagar|aparencia|nova|redefinir)$/, '').replace(/^\/loja\/(apagar|senha)$/, '/loja') + location.search + location.hash);
for (const r of $$('[data-ver]')) {
  r.hidden = false;
  r.addEventListener('change', (e) => { $(`#${r.dataset.ver}`).type = e.target.checked ? 'text' : 'password'; });
}
// Preço digitado e não salvo: o navegador pergunta antes de sair da página.
for (const f of $$('[data-avisar]')) {
  let mexeu = false;
  f.addEventListener('input', (e) => { mexeu ||= Boolean(e.target.name); });
  f.addEventListener('submit', () => { mexeu = false; });
  addEventListener('beforeunload', (e) => { if (mexeu) e.preventDefault(); });
}

// Página inicial: riscar um item da amostra refaz os dois totais.
const amostra = $('[data-amostra]');
if (amostra) {
  const somar = () => { for (const t of $$('[data-total]', amostra)) t.textContent = reais($$('input:not(:checked)', amostra).reduce((s, c) => s + Number(c.dataset[t.dataset.total]), 0)); };
  amostra.addEventListener('change', somar); somar();
}
// Telefone sem DDD: avisa no próprio campo, antes de enviar e perder a senha digitada.
for (const c of $$('input[type=tel]')) {
  const conferir = () => { const d = c.value.replace(/\D/g, '').replace(/^(55|0)(?=\d{10,11}$)/, ''); c.setCustomValidity(!c.value.trim() || /^[1-9]\d{9,10}$/.test(d) ? '' : 'Use o DDD e o número. Exemplo: (11)\u00a095555-0100.'); };
  c.addEventListener('input', conferir); conferir();
}
// Preço que não dá para entender avisa na hora, em vez de sumir ou virar outro valor.
for (const c of $$('input[inputmode=decimal]')) {
  const conferir = () => c.setCustomValidity(precoValido(c.value) ? '' : 'Escreva só o número, como 12,90.');
  c.addEventListener('input', conferir); conferir();
}
// Nenhum aviso entra enquanto o dedo ou o botão do mouse está apertado.
let apertado = false; for (const [e, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) addEventListener(e, () => { apertado = v; }, true);
const semToque = (fn, ms) => setTimeout(function quando() { if (apertado) setTimeout(quando, 100); else fn(); }, ms);
// Vírgula esquecida ou preços trocados: com a resposta na hora, o erro iria direto para a família.
// Aparece e some durante a digitação, nunca ao sair do campo: se a página mudasse de altura nessa hora, o botão sairia de baixo do dedo e o envio se perderia.
const duvidaDoPreco = (c, grupo) => {
  if (!precoValido(c.value)) return '';
  const [eco, comp] = $$('input[inputmode=decimal]', grupo).map((i) => centavos(i.value)); const valor = centavos(c.value);
  if (/^\d{3,}$/.test(c.value.trim())) return `Vai ficar ${reais(valor)}. Se for ${reais(valor / 100)}, ponha a vírgula.`;
  return eco !== null && comp !== null && eco > comp ? 'O econômico está mais caro que o completo. Ao salvar, os dois trocam de lugar.' : '';
};
addEventListener('input', (e) => {
  const c = e.target; const grupo = c.matches?.('input[inputmode=decimal]') && c.closest('.precos'); if (!grupo) return;
  let nota = $('.confira-preco', grupo); clearTimeout(grupo.espera); if (nota && !duvidaDoPreco(c, grupo)) nota.textContent = '';
  grupo.espera = semToque(() => {
    const texto = duvidaDoPreco(c, grupo); if (!texto && !nota) return;
    if (!nota) { nota = Object.assign(document.createElement('p'), { className: 'confira-preco' }); nota.setAttribute('role', 'status'); grupo.append(nota); }
    nota.textContent = texto;
  }, 400);
});
// O endereço errado só aparece no dia em que a pessoa esquece a senha.
for (const c of $$('input[type=email]')) {
  const conferir = () => { const [, casa = ''] = c.value.trim().toLowerCase().split('@'); c.setCustomValidity(casa && !/\.[a-z]{2,}$/.test(casa) ? 'Faltou o final do e-mail, como .com ou .com.br.' : /^(gmail|hotmail|outlook|yahoo|icloud)\.(con|co|cm|cmo|om|comm)$|^(gmial|gmai|gamil|hotmial|hotmal|outlok)\./.test(casa) ? `Confira o final do e-mail: ${casa}.` : ''); };
  c.addEventListener('input', conferir); conferir();
}
// O aviso aparece ao lado do campo, em português, quando a pessoa sai dele ou tenta enviar. Some assim que ela corrige.
const motivo = (c) => {
  const v = c.validity;
  if (v.valueMissing) return c.type === 'file' ? 'Escolha um arquivo.' : 'Preencha este campo.';
  if (v.tooShort) return `Use pelo menos ${c.minLength} caracteres. Faltam ${c.minLength - c.value.length}.`;
  if (v.typeMismatch) return 'Confira o e-mail. Exemplo: nome@loja.com.br.';
  if (v.rangeUnderflow || v.rangeOverflow || v.badInput || v.stepMismatch) return `Use um número de ${c.min} a ${c.max}.`;
  return c.validationMessage;
};
const avisar = (c) => {
  const id = `${c.id || c.name}-erro`; let e = document.getElementById(id); const dicas = (c.getAttribute('aria-describedby') ?? '').split(' ').filter((d) => d && d !== id);
  if (c.validity.valid) { e?.remove(); c.removeAttribute('aria-invalid'); if (dicas.length) c.setAttribute('aria-describedby', dicas.join(' ')); else c.removeAttribute('aria-describedby'); return; }
  if (!e) { e = document.createElement('p'); e.id = id; e.className = 'erro-campo'; const linha = c.closest('.precos'); if (linha) linha.append(e); else (c.closest('.visor') ?? (c.closest('.item') ? c.closest('.item').lastElementChild : c)).after(e); }
  e.textContent = motivo(c); c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', [...dicas, id].join(' '));
};
let primeiro = null;
for (const c of $$('form[method=post] :is(input, textarea):not([type=hidden], [type=checkbox], [type=radio])')) {
  c.addEventListener('invalid', (e) => {
    e.preventDefault(); avisar(c); if (primeiro) return;
    primeiro = c; c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'center' }); setTimeout(() => { primeiro = null; });
  });
  c.addEventListener('input', () => { if (c.hasAttribute('aria-invalid')) avisar(c); });
  // Espera o toque terminar: se o aviso entrasse antes, o botão sairia de baixo do dedo.
  c.addEventListener('blur', () => semToque(() => { if (c.value && !c.validity.valid) avisar(c); }, 250));
}
/* Família: ir ao WhatsApp e voltar pode recarregar a página. O que ela riscou fica guardado nesta aba. */
const rascunho = $('[data-rascunho]');
if (rascunho) {
  const chave = `rascunho-${rascunho.dataset.rascunho}`; const campos = $$('[name]:not(button)', rascunho);
  try {
    const antes = $('[role=alert]', rascunho) ? null : JSON.parse(sessionStorage.getItem(chave));
    for (const c of antes ? campos : []) if (c.name in antes) { if (c.type === 'checkbox') c.checked = antes[c.name]; else c.value = antes[c.name]; }
  } catch { /* sem armazenamento, a página funciona igual */ }
  rascunho.addEventListener('input', () => { try { sessionStorage.setItem(chave, JSON.stringify(Object.fromEntries(campos.map((c) => [c.name, c.type === 'checkbox' ? c.checked : c.value])))); } catch { /* idem */ } });
  // Quem já preencheu o nome nesta aba não preenche de novo na lista do outro filho.
  const quem = ['familia', 'whatsapp'].map((n) => rascunho.elements[n]);
  // No balcão, cada pedido é de um cliente diferente: nada disso vale.
  const lembrar = !rascunho.hasAttribute('data-no-balcao');
  if (lembrar) try { const antes = JSON.parse(sessionStorage.getItem('quem')); for (const c of quem) { c.value ||= antes?.[c.name] ?? ''; if (c.type === 'tel') c.dispatchEvent(new Event('input')); } } catch { /* idem */ }
  if (lembrar) rascunho.addEventListener('submit', () => { try { sessionStorage.setItem('quem', JSON.stringify(Object.fromEntries(quem.map((c) => [c.name, c.value])))); } catch { /* idem */ } });
  // Menos e mais ao lado da quantidade: no celular, é um toque em vez de abrir o teclado.
  for (const c of $$('input.qtd', rascunho)) {
    const passo = Object.assign(document.createElement('span'), { className: 'passo' }); c.replaceWith(passo); passo.append(c);
    const acertar = () => { menos.disabled = Number(c.value) <= Number(c.min); };
    const botao = (sinal, nome, soma) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: sinal }); b.setAttribute('aria-label', `${nome}: ${c.getAttribute('aria-label')}`); b.addEventListener('click', () => { c.value = Math.min(c.max, Math.max(c.min, (Number(c.value) || 0) + soma)); c.dispatchEvent(new Event('input', { bubbles: true })); }); return b; };
    const menos = botao('−', 'Diminuir', -1); passo.prepend(menos); passo.append(botao('+', 'Aumentar', 1)); c.addEventListener('input', acertar); acertar();
  }
  // O botão diz quantos itens vão no pedido, e o número muda a cada item riscado.
  const botao = $('[data-contar]', rascunho); const semNumero = botao.textContent;
  const contar = () => { const q = $$('.item:not([data-acabou]) [type=checkbox]:not(:checked)', rascunho).length; botao.textContent = q ? `${botao.dataset.contar} ${q} ${q === 1 ? 'item' : 'itens'}` : semNumero; };
  contar(); rascunho.addEventListener('change', contar);
  rascunho.addEventListener('submit', () => { try { sessionStorage.removeItem(chave); } catch { /* idem */ } });
}

/* Papelaria: cada item separado fica salvo na hora, porque alguém sempre chama no balcão. */
const separar = $('[data-separar]');
if (separar) {
  const [salvo, guardar] = [$('[data-salvo]'), $('button[value=salvar]', separar)];
  let fila = Promise.resolve(); const caixas = $$('input[type=checkbox]', separar); const contar = () => { $('[data-feitos]').textContent = caixas.filter((c) => c.checked).length; };
  const salvar = async (soOlhar) => {
    const dados = new URLSearchParams(new FormData(separar)); dados.set('acao', 'salvar'); const enviado = caixas.map((c) => c.checked);
    let ok = false;
    try {
      const r = await fetch(separar.getAttribute('action'), { method: 'POST', body: dados, headers: { accept: 'application/json' }, redirect: 'manual', keepalive: true });
      const agora = r.ok && await r.json(); ok = Boolean(agora && agora.salvo);
      // Outra pessoa terminou, cancelou ou ajustou este pedido: a folha desta tela não vale mais.
      if (agora && (!ok || agora.mudou !== separar.dataset.mudou)) return location.reload();
      // Traz o que foi separado em outra tela, sem mexer no que a pessoa tocou enquanto isto salvava.
      if (ok) { caixas.forEach((c, k) => { if (c.checked === enviado[k]) c.checked = agora.separados.includes(Number(c.name.slice(3))); }); $('[name=antes]', separar).value = agora.separados.join(','); contar(); }
    } catch { /* sem internet: o botão Salvar continua na tela */ }
    if (soOlhar) return;
    salvo.textContent = ok ? 'Salvo.' : 'Não salvou. Toque em Salvar.'; guardar.hidden = ok;
  };
  separar.addEventListener('change', () => { contar(); fila = fila.then(() => salvar()); });
  const olhar = () => { if (document.visibilityState === 'visible') fila = fila.then(() => salvar(true)); };
  setInterval(olhar, 10_000); document.addEventListener('visibilitychange', olhar);
}

/* Preços: vai só o produto em que a pessoa mexeu. Outra tela aberta há mais tempo não desfaz o preço novo. */
for (const f of $$('form[action="/precos"],form[action="/precos/marcas"]')) f.addEventListener('formdata', (e) => {
  const codigo = (c) => c.name.slice(c.name.indexOf(':') + 1); const campos = [...f.elements].filter((c) => c.name?.includes(':'));
  const mexidos = new Set(campos.filter((c) => (c.type === 'checkbox' ? c.checked !== c.defaultChecked : c.value !== c.defaultValue)).map(codigo));
  for (const c of campos) if (!mexidos.has(codigo(c))) e.formData.delete(c.name);
});

/* A conversa do WhatsApp abriu: anota para a equipe não avisar duas vezes. Só diz que abriu; quem envia é a pessoa. */
const avisado = $('[data-avisado]');
if (avisado) $('a.avisar').addEventListener('click', async () => {
  let ok = false; try { const r = await fetch(avisado.dataset.avisado, { method: 'POST', redirect: 'manual', keepalive: true }); ok = r.ok && (await r.json()).salvo; } catch { /* sem internet: fica sem a anotação */ }
  if (ok) avisado.textContent = 'Conversa aberta agora. Já aparece no painel.';
});

/* Espera uma etapa mudar: leitura da foto, orçamento ou Pix. */
const espera = $('[data-aguardar]');
if (espera) {
  let relogio; const mudou = (s) => s.etapa !== espera.dataset.etapa || String(s.mudou ?? '') !== (espera.dataset.mudou ?? '');
  const olhar = async () => {
    clearTimeout(relogio);
    try {
      const r = await fetch(espera.dataset.aguardar);
      if (r.status === 404 || (r.ok && mudou(await r.json()))) return location.reload();
    } catch { /* sem internet: tenta de novo */ }
    clearTimeout(relogio); relogio = setTimeout(olhar, { orcar: 15_000, enviado: 60_000, separar: 60_000, pronto: 60_000 }[espera.dataset.etapa] ?? 2500);
  };
  relogio = setTimeout(olhar, 1500);
  // Voltou do WhatsApp ou desbloqueou o celular: confere na hora, sem esperar o relógio.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') olhar(); });
}

/* Uma leitura de fotos terminou. */
const novidade = $('[data-novidades]');
if (novidade) setInterval(async () => {
  try {
    if ((await (await fetch(novidade.dataset.novidades)).json()).atual === novidade.dataset.atual) return;
    novidade.hidden = false; document.title = novidade.dataset.titulo;
  } catch { /* tenta na próxima */ }
}, 15_000);

/* Aviso no balcão: em qualquer tela da loja, mostra a lista que chegou e o pedido confirmado, com som se a loja quiser. */
const guardado = { ler: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, por: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navegação privada */ } } };
const avisos = $('[data-avisos]');
if (avisos) {
  // Entre uma página e outra, continua de onde a anterior parou. Depois de um tempo fechado, começa do zero: o painel já mostra tudo.
  let desde = Number(avisos.dataset.desde); const parou = Number(guardado.ler('avisos-ate')); if (parou && parou < desde && desde - parou < 5 * 60_000) desde = parou;
  const tituloDaPagina = () => document.title.replace(/^🔔 [^|]*\| /, '');
  let audio; let repetir; let falhas = 0; const chegaram = [];

  const tocar = () => {
    if (audio?.state !== 'running') return;
    [[0, 660], [.16, 880], [.32, 1320]].forEach(([quando, tom]) => {
      const o = audio.createOscillator(); const g = audio.createGain(); const t = audio.currentTime + quando;
      o.type = 'triangle'; o.frequency.value = tom; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .55);
    });
  };
  const mostrarSom = () => {
    const chave = $('[data-som]'); if (!chave) return;
    const ligado = guardado.ler('som') === '1'; const preso = ligado && audio?.state !== 'running';
    chave.checked = ligado; $('[data-ouvir]').hidden = !ligado;
    $('[data-som-nota]').textContent = preso ? 'O navegador pausou o som. Clique em qualquer lugar da página para voltar.' : 'Deixe o Tá na Lista aberto no computador do balcão.';
  };
  const ligarSom = async () => {
    if (guardado.ler('som') !== '1') return;
    try { audio ??= new AudioContext(); audio.onstatechange = mostrarSom; if (audio.state !== 'running') await Promise.race([audio.resume(), new Promise((ok) => { setTimeout(ok, 400); })]); } catch { /* navegador sem som */ }
    mostrarSom();
  };
  // Alguém está no computador: o som para de repetir e volta a funcionar, se o navegador tinha pausado.
  const chegouGente = () => { clearInterval(repetir); document.title = tituloDaPagina(); if (audio?.state !== 'running') ligarSom(); };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, chegouGente);
  document.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-som]')) return;
    guardado.por('som', e.target.checked ? '1' : '0'); clearInterval(repetir); mostrarSom();
    if (e.target.checked) { await ligarSom(); tocar(); try { await Notification.requestPermission(); } catch { /* sem aviso do sistema */ } }
  });
  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ouvir]')) { await ligarSom(); tocar(); }
    const fechar = e.target.closest('[data-fechar]'); if (fechar) { chegaram.length = 0; desenhar(); }
  });

  const el = (tag, props, ...filhos) => { const x = Object.assign(document.createElement(tag), props); x.append(...filhos); return x; };
  const cartao = (titulo, texto, link, acao) => {
    const fechar = el('button', { type: 'button', className: 'claro', textContent: '×', ariaLabel: 'Fechar aviso' }); fechar.dataset.fechar = '';
    return el('div', { className: 'chegou' }, el('p', {}, el('strong', { textContent: titulo }), el('span', { textContent: texto })), el('a', { className: 'botao', href: link, textContent: acao }), fechar);
  };
  // Um cartão só, mesmo com muita coisa chegando: não pode cobrir o trabalho de quem está no balcão.
  const juntos = (lista) => { const nomes = [...new Set(lista.map((c) => c.nome))]; return lista.length === 1 ? lista[0] : { titulo: `${lista.length} novidades nos pedidos`, texto: nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ''), link: '/painel' }; };
  function desenhar(parado) {
    const c = chegaram.length > 0 && juntos(chegaram);
    avisos.replaceChildren(...(parado ? [parado] : c ? [cartao(c.titulo, c.texto, c.link, chegaram.length > 1 ? 'Ver' : 'Abrir')] : []));
  }
  function avisarBalcao(novos) {
    chegaram.push(...novos); desenhar();
    document.title = `🔔 ${chegaram.length > 1 ? `${chegaram.length} novidades` : chegaram[0].titulo} | ${tituloDaPagina()}`;
    // Com o site aberto em duas abas, só uma toca.
    const ultimo = novos.at(-1).id; if (guardado.ler('avisos-ultimo') === ultimo) return;
    guardado.por('avisos-ultimo', ultimo); tocar();
    clearInterval(repetir); let vezes = 0; repetir = setInterval(() => { tocar(); if (++vezes === 2) clearInterval(repetir); }, 30_000);
    if (document.hidden && guardado.ler('som') === '1') try {
      const c = juntos(novos);
      const aviso = new Notification(c.titulo, { body: c.texto, icon: '/icone.svg', tag: ultimo }); aviso.onclick = () => { focus(); location.href = c.link; };
    } catch { /* sem permissão ou sem suporte: fica o som e o título */ }
  }

  /* No painel, os pedidos se atualizam sem recarregar: a busca e o som continuam como estavam. */
  async function renovarPainel() {
    const nova = new DOMParser().parseFromString(await (await fetch('/painel')).text(), 'text/html'); const [de, para] = [$('main > .coluna'), $('main > .coluna', nova)];
    if (!para || !$('[data-avisos]', nova)) return;
    const foco = document.activeElement; const volta = de.contains(foco) && (foco.id ? `#${foco.id}` : foco.matches('a[href]') ? `a[href="${foco.getAttribute('href')}"]` : foco.matches('[data-som]') ? '[data-som]' : null); const texto = $('#busca')?.value ?? ''; const cursor = foco.id === 'busca' && foco.selectionStart;
    for (const d of $$('.antigos[open]', de)) { const igual = $(`#${d.id}`, para); if (igual) igual.open = true; }
    de.replaceWith(para); avisos.dataset.atual = $('[data-avisos]', nova).dataset.atual;
    if (!document.title.startsWith('🔔')) document.title = nova.title;
    ligarBusca(texto); mostrarSom();
    if (volta) $(volta, para)?.focus({ preventScroll: true }); if (cursor !== false) $('#busca')?.setSelectionRange(cursor, cursor);
  }

  let olhando = false;
  const olhar = async () => {
    if (olhando) return; olhando = true;
    try {
      const r = await fetch(`${avisos.dataset.avisos}?desde=${desde}`);
      if (r.redirected) { clearInterval(relogio); desenhar(cartao('Você saiu da conta', 'Entre de novo para receber os avisos.', '/entrar', 'Entrar')); return; }
      if (!r.ok) throw new Error(r.status);
      const { atual, agora, novos } = await r.json();
      if (falhas >= 3) desenhar(); falhas = 0;
      desde = agora; guardado.por('avisos-ate', agora);
      if (location.pathname === '/painel' && atual !== avisos.dataset.atual) await renovarPainel().catch(() => { /* fica como estava; tenta na próxima */ });
      if (novos.length) avisarBalcao(novos);
    } catch { if (++falhas === 3) desenhar(cartao('Os avisos pararam', 'Confira a internet deste computador.', location.href, 'Tentar de novo')); } finally { olhando = false; }
  };
  const relogio = setInterval(olhar, 10_000); addEventListener('online', olhar); document.addEventListener('visibilitychange', () => { if (!document.hidden) olhar(); });
  setTimeout(olhar, 800); ligarSom(); mostrarSom();
}

/** Onde está o desenho, sem a margem branca ou transparente em volta. Com a margem, o logotipo aparece minúsculo no topo da página.
 * Fundo de outra cor faz parte do logotipo e fica como veio. */
function semMargem(img) {
  const e = Math.min(1, 512 / Math.max(img.width, img.height)); const w = Math.max(1, Math.round(img.width * e)); const h = Math.max(1, Math.round(img.height * e));
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d'); c.drawImage(img, 0, 0, w, h); const { data } = c.getImageData(0, 0, w, h);
  const vazio = (i) => data[i + 3] < 12 || (data[i] > 244 && data[i + 1] > 244 && data[i + 2] > 244);
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!vazio((y * w + x) * 4)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return [0, 0, img.width, img.height];
  const folga = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03) + 1; x0 = Math.max(0, x0 - folga); y0 = Math.max(0, y0 - folga); x1 = Math.min(w, x1 + 1 + folga); y1 = Math.min(h, y1 + 1 + folga);
  return [x0 / e, y0 / e, Math.min(img.width, x1 / e) - x0 / e, Math.min(img.height, y1 / e) - y0 / e];
}
/* Cara da loja: a amostra muda na hora, e o logotipo é diminuído antes de enviar. */
const aparencia = $('[data-aparencia]');
if (aparencia) {
  const previa = $('[data-previa]', aparencia); const arquivo = $('#logo');
  aparencia.addEventListener('input', (e) => { if (e.target.name === 'loja') $('strong', previa).textContent = e.target.value.trim() || 'Sua papelaria'; });
  aparencia.addEventListener('change', async (e) => {
    if (e.target.name === 'cor') { previa.classList.remove(...[...previa.classList].filter((c) => c.startsWith('cor-'))); previa.classList.add(`cor-${e.target.value}`); }
    if (e.target.name === 'sem_logo') for (const i of $$('img', previa)) i.hidden = e.target.checked;
    if (e.target !== arquivo || !arquivo.files[0]) return;
    try {
      const img = await createImageBitmap(arquivo.files[0]); const [x, y, w, h] = semMargem(img); const escala = Math.min(1, 512 / Math.max(w, h));
      const tela = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * escala)), height: Math.max(1, Math.round(h * escala)) });
      tela.getContext('2d').drawImage(img, x, y, w, h, 0, 0, tela.width, tela.height);
      const blob = await new Promise((ok) => { tela.toBlob(ok, 'image/png'); });
      const pronto = new DataTransfer(); pronto.items.add(new File([blob], 'logotipo.png', { type: 'image/png' })); arquivo.files = pronto.files;
      for (const i of $$('img', previa)) i.remove();
      $('.casa', previa).prepend(Object.assign(new Image(), { className: 'logo', alt: '', src: URL.createObjectURL(blob) }));
      arquivo.setCustomValidity('');
    } catch { arquivo.setCustomValidity('Não abrimos esse arquivo. Use uma imagem JPG, PNG ou WebP.'); }
    avisar(arquivo);
  });
}

/* Foto de celular tem vários MB: diminui antes de enviar. */
const fotos = $('#fotos');
if (fotos) {
  const diminuir = async (f) => {
    if (!f.type.startsWith('image/')) return f;
    try {
      const img = await createImageBitmap(f, { imageOrientation: 'from-image' });
      const escala = Math.min(1, 2000 / Math.max(img.width, img.height));
      if (escala === 1 && f.size < 1_000_000) return f;
      const tela = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * escala), height: Math.round(img.height * escala) });
      tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
      const blob = await new Promise((ok) => { tela.toBlob(ok, 'image/jpeg', 0.86); });
      return blob ? new File([blob], 'lista.jpg', { type: 'image/jpeg' }) : f;
    } catch { return f; }
  };
  const botao = $('button', fotos.form); const visor = fotos.closest('[data-visor]'); const texto = $('[data-visor-texto]', visor);
  const pedido = texto.textContent; visor.classList.add('ativo'); texto.hidden = false;
  const mostrar = () => {
    for (const v of $$('img', visor)) { URL.revokeObjectURL(v.src); v.remove(); }
    texto.textContent = fotos.files.length ? [...fotos.files].map((f) => (f.type.startsWith('image/') ? '' : f.name)).filter(Boolean).join(', ') || 'Toque para trocar' : pedido;
    for (const f of fotos.files) if (f.type.startsWith('image/')) visor.prepend(Object.assign(new Image(), { src: URL.createObjectURL(f), alt: 'Foto escolhida' }));
  };
  fotos.addEventListener('change', async () => {
    botao.disabled = true;
    const pronto = new DataTransfer();
    for (const f of await Promise.all([...fotos.files].map(diminuir))) pronto.items.add(f);
    fotos.files = pronto.files;
    botao.disabled = false; mostrar();
  });
}

/* Família: total ao vivo e escolha de tudo de uma vez. */
const orcamento = $('[data-orcamento]');
if (orcamento) {
  const linha = $('[data-total]', orcamento);
  const somar = () => {
    let total = 0;
    for (const li of $$('[data-qtd]', orcamento)) total += Number(li.dataset.qtd) * Number($('[data-unico]', li)?.dataset.unico ?? $('input:checked', li).dataset.preco);
    $('strong', linha).textContent = reais(total);
    linha.hidden = false;
    const marcados = $$('input[type=radio]:checked', orcamento);
    for (const b of $$('[data-todos]', orcamento)) b.setAttribute('aria-pressed', marcados.every((r) => r.value === b.dataset.todos));
  };
  // Ajuste de um pedido confirmado: a quantidade muda aqui, e o que sai conta zero.
  for (const li of $$('[data-ajuste]', orcamento)) li.addEventListener('input', () => {
    const fora = $('[name^=tirar]', li).checked; const q = Math.max(1, Math.trunc(Number($('[name^=qtd]', li).value)) || 1);
    li.classList.toggle('riscado', fora); li.dataset.qtd = fora ? 0 : q; $('.q', li).textContent = `${q} ×`; somar();
  });
  orcamento.addEventListener('change', somar);
  for (const b of $$('[data-todos]', orcamento)) b.addEventListener('click', () => { for (const r of $$(`input[value=${b.dataset.todos}]`, orcamento)) r.checked = true; somar(); });
  somar();
}

/* Papelaria: totais enquanto digita. O servidor refaz a conta. */
const montar = $('[data-montar]');
if (montar) {
  const quadro = $('[data-totais]', montar);
  const somar = () => {
    const soma = [0, 0];
    for (const d of $$('[data-item]', montar)) {
      const fora = $('input[name^=falta]', d).checked;
      const [eco, comp] = $$(':scope>input', d).map((i) => centavos(i.value));
      const qtd = Number($('input[type=number]', d).value) || 1;
      d.classList.toggle('riscado', fora); d.classList.toggle('sem', !fora && eco === null && comp === null);
      if (!fora) { soma[0] += (eco ?? comp ?? 0) * qtd; soma[1] += (comp ?? eco ?? 0) * qtd; }
    }
    $$('strong', quadro).forEach((s, i) => { s.textContent = reais(soma[i]); });
    quadro.hidden = false;
  };
  montar.addEventListener('input', somar);
  // Enter em um campo de preço vai para o próximo, em vez de enviar o orçamento pela metade.
  montar.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input[type=text],input[type=number]')) return;
    e.preventDefault();
    const campos = $$('[data-item]>input', montar);
    campos[campos.indexOf(e.target) + 1]?.focus();
  });
  somar();
}

/* Família: voltar à página da loja e achar o próprio pedido. Fica só neste aparelho. */
const NO_PEDIDO = { lendo: 'Lendo a foto', erro: 'Mandar outra foto', revisando: 'Continuar', orcar: 'Esperando preço', enviado: 'Orçamento pronto', separar: 'Em separação', pronto: 'Pode buscar' };
const lembradas = (loja) => { try { return JSON.parse(localStorage.getItem(`listas-${loja}`)) ?? []; } catch { return []; } };
const lembrar = (loja, listas) => { try { if (listas.length) localStorage.setItem(`listas-${loja}`, JSON.stringify(listas.slice(0, 4))); else localStorage.removeItem(`listas-${loja}`); } catch { /* sem armazenamento, a página funciona igual */ } };
const desta = $('[data-lembrar]');
if (desta) {
  const { lembrar: id, loja, nome, etapa } = desta.dataset;
  lembrar(loja, [...(['entregue', 'cancelado'].includes(etapa) ? [] : [{ id, nome }]), ...lembradas(loja).filter((l) => l.id !== id)]);
}
const daqui = location.pathname.match(/^\/l\/([\w-]+)$/)?.[1];
if (daqui) (async () => {
  const listas = lembradas(daqui); if (!listas.length) return;
  const achadas = (await Promise.all(listas.map(async (l) => {
    try { const r = await fetch(`/p/${l.id}/status`); return r.status === 404 ? null : { ...l, etapa: r.ok ? (await r.json()).etapa : '' }; } catch { return { ...l, etapa: '' }; }
  }))).filter((l) => l && !['entregue', 'cancelado'].includes(l.etapa));
  lembrar(daqui, achadas.map(({ id, nome }) => ({ id, nome }))); if (!achadas.length) return;
  const cartao = Object.assign(document.createElement('section'), { className: 'folha minhas' }); const ul = Object.assign(document.createElement('ul'), { className: 'pedidos' });
  cartao.append(Object.assign(document.createElement('h2'), { textContent: achadas.length === 1 ? 'Sua lista' : 'Suas listas' }), ul);
  for (const l of achadas) {
    const a = Object.assign(document.createElement('a'), { href: `/p/${l.id}` }); const li = document.createElement('li');
    a.append(Object.assign(document.createElement('span'), { textContent: l.nome }), Object.assign(document.createElement('strong'), { textContent: NO_PEDIDO[l.etapa] ?? 'Abrir' })); li.append(a); ul.append(li);
  }
  $('.topo').after(cartao);
})();

ligarBusca();
function ligarBusca(texto = '') {
  const busca = $('#busca'); if (!busca) return;
  busca.closest('[data-busca]').hidden = false;
  const liso = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let fechados = null;
  busca.addEventListener('input', () => {
    if (busca.value.trim()) { fechados ??= $$('.antigos:not([open])'); for (const d of $$('.antigos')) d.open = true; } else { for (const d of fechados ?? []) d.open = false; fechados = null; }
    for (const d of $$('[data-nome]')) d.hidden = !liso(d.dataset.nome).includes(liso(busca.value.trim()));
  });
  busca.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  if (texto) { busca.value = texto; busca.dispatchEvent(new Event('input')); }
}

// O aviso de erro não pode ficar fora da tela nem atrás da barra fixa. Fica por último, quando a página já tem a altura final.
const aviso = $$('main [role=alert]').find((e) => e.checkVisibility?.() ?? true);
if (aviso) { aviso.scrollIntoView({ block: 'center' }); $('[autofocus]')?.focus({ preventScroll: true }); }

/* A lista da escola quase sempre é um PDF com texto. O leitor só é baixado quando alguém escolhe um arquivo. */
for (const q of $$('[data-pdf]')) {
  const entrada = $('input[type=file]', q); const aviso = $('[role=status]', q); const campo = $(`#${q.dataset.pdf}`); const escolha = $('.turmas', q); const varias = 'varias' in q.dataset; q.hidden = false;
  const PORQUE = { foto: 'é uma foto, sem texto para copiar. Digite os itens, ou copie com o Google Lens', vazio: 'não tem itens que o site reconheça. Copie o texto e cole abaixo', senha: 'pede senha para abrir', grande: 'é grande demais', erro: 'não abriu' };
  const escrever = (texto) => { campo.value = texto; campo.rows = Math.min(16, Math.max(campo.rows, texto.split('\n').length + 2)); campo.dispatchEvent(new Event('input', { bubbles: true })); campo.focus({ preventScroll: true }); campo.scrollTop = 0; campo.scrollIntoView({ block: 'center' }); };
  const conta = (k, um, dois) => `${k} ${k === 1 ? um : dois}`;
  const umaSo = (l) => {
    let texto = ''; for (const linha of l.linhas) { if (texto.length + linha.length > 5900) break; texto += `${linha}\n`; }
    for (const [id, valor] of [['escola', l.escola], ['turma', l.turma]]) { const c = $(`#${id}`, q.closest('form')); if (c && !c.value.trim()) c.value = valor; }
    aviso.textContent = `${conta(l.linhas.length, 'item encontrado', 'itens encontrados')}${l.turma && `, ${l.turma}`}. Confira abaixo e continue.`; escrever(texto.trim());
  };
  entrada.addEventListener('change', async () => {
    const arquivos = [...entrada.files]; if (!arquivos.length) return;
    escolha.hidden = true; escolha.replaceChildren(); aviso.textContent = arquivos.length > 1 ? `Lendo ${arquivos.length} arquivos…` : 'Lendo o arquivo…'; q.setAttribute('aria-busy', 'true');
    let r; try { r = await (await import('/pdf.js')).lerPdfs(arquivos.slice(0, 40)); } catch { r = { listas: [], falhas: arquivos.map((f) => ({ nome: f.name, motivo: 'erro' })) }; }
    q.removeAttribute('aria-busy'); entrada.value = '';
    const ruins = r.falhas.map((f) => `${varias ? `“${f.nome}”` : 'Este PDF'} ${PORQUE[f.motivo]}.`).join(' ');
    if (!r.listas.length) { aviso.textContent = ruins; return; }
    if (varias) {
      const daEscola = $('#escola-pdf', q).value.trim(); const limpo = (s) => s.replace(/[|#\s]+/g, ' ').trim();
      const blocos = r.listas.map((l) => `# ${limpo(daEscola || l.escola)} | ${limpo(l.turma || l.arquivo.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '))}\n${l.linhas.join('\n')}`); const semNome = !daEscola && r.listas.some((l) => !l.escola);
      escrever([campo.value.trim(), ...blocos].filter(Boolean).join('\n\n'));
      aviso.textContent = `${conta(r.listas.length, 'turma encontrada', 'turmas encontradas')} em ${conta(arquivos.length - r.falhas.length, 'arquivo', 'arquivos')}. ${semNome ? 'Falta o nome da escola em alguma: escreva antes da barra.' : 'Confira escola, turma e itens antes de cadastrar.'} ${ruins}`; return;
    }
    if (r.listas.length === 1) { umaSo(r.listas[0]); return; }
    aviso.textContent = `Este PDF tem ${r.listas.length} turmas. Qual é a sua?`; escolha.hidden = false;
    escolha.append(...r.listas.map((l) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'claro', textContent: l.turma }); b.addEventListener('click', () => { umaSo(l); escolha.hidden = true; }); return b; })); escolha.firstChild.focus();
  });
}
