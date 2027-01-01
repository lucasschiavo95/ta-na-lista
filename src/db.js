import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CATALOGO, naOrdem, normal, ordemDaTurma } from './logica.js';

export const DAY = 86_400_000;
export const ENVIOS_TESTE = 3;
export const VALIDADE_DIAS = 5;
export const GUARDAR_DIAS = 90;
export const RASCUNHO_DIAS = 2;
const SESSAO_DIAS = 30;
/** pedidos.balcao soma 1 se a loja fez o pedido com o cliente na frente, e 2 se foi ela que confirmou por ele. */
export const feitoNaLoja = (p) => (p.balcao & 1) > 0;
export const fechadoNaLoja = (p) => (p.balcao & 2) > 0;
/** A família pediu de novo um orçamento que tinha vencido. */
export const pediuDeNovo = (p) => p.etapa === 'orcar' && Boolean(p.enviado_em) && p.pedido_em > p.enviado_em;
/** Etapas que a papelaria enxerga. Antes disso o pedido é um rascunho da família. */
export const DA_LOJA = ['orcar', 'enviado', 'separar', 'pronto', 'entregue', 'cancelado'];
const marcas = (lista) => lista.map(() => '?').join(',');
const novoId = () => randomBytes(18).toString('base64url');
const porTurma = (listas) => listas.sort((a, b) => a.escola.localeCompare(b.escola, 'pt-BR') || ordemDaTurma(a.turma) - ordemDaTurma(b.turma) || a.turma.localeCompare(b.turma, 'pt-BR', { numeric: true }));

/** Loja montada por nós antes de alguém dizer o e-mail: a papelaria escreve o dela ao criar a senha. */
export const temEmail = (loja) => loja.email.includes('@');
const semEmailAinda = () => `pendente:${novoId()}`;

export const pago = (loja, agora = Date.now()) => (loja.pago_ate ?? 0) > agora;
/** O plano acabou, ou a temporada: a loja não consegue mais responder por aqui, e a família precisa saber antes de mandar a lista. */
export const fechada = (loja, fimDaTemporada, agora = Date.now()) => !pago(loja, agora) && (Boolean(loja.pago_ate) || agora > fimDaTemporada);

export function openDb(path) {
  const db = new DatabaseSync(path);
  const acervoNovo = !db.prepare(`select 1 from sqlite_master where name='acervo'`).get();
  db.exec(`
    pragma journal_mode = wal;
    pragma foreign_keys = on;
    pragma secure_delete = on;
    create table if not exists lojas (
      id text primary key, nome text not null, email text not null unique, senha text not null,
      whatsapp text not null, endereco text not null default '', slug text not null unique,
      envios integer not null check (envios >= 0), leituras integer not null default 0,
      tokens_entrada integer not null default 0, tokens_saida integer not null default 0,
      pago_ate integer, criado_em integer not null,
      na_hora integer not null default 0, montagem integer not null default 0,
      horario text not null default '', cor text not null default 'azul', logo integer not null default 0
    );
    create table if not exists logos (
      loja_id text primary key references lojas(id) on delete cascade, tipo text not null, bytes blob not null
    );
    create table if not exists sessoes (
      token text primary key, loja_id text not null references lojas(id) on delete cascade,
      tipo text not null, expira_em integer not null
    );
    create table if not exists precos (
      loja_id text not null references lojas(id) on delete cascade, codigo text not null,
      nome text not null, eco integer, comp integer, falta integer not null default 0, primary key (loja_id, codigo)
    );
    create table if not exists pedidos (
      id text primary key, loja_id text not null references lojas(id) on delete cascade,
      etapa text not null, familia text not null default '', whatsapp text not null default '',
      itens text not null default '[]', erro text, tentativas integer not null default 0,
      criado_em integer not null, pedido_em integer, enviado_em integer, confirmado_em integer,
      origem text not null default '', balcao integer not null default 0, avisado_em integer,
      mudou_em integer, cancelado_em integer, cancelado_por text not null default ''
    );
    create table if not exists arquivos (
      pedido_id text not null references pedidos(id) on delete cascade, n integer not null,
      tipo text not null, bytes blob not null, primary key (pedido_id, n)
    );
    create table if not exists listas (
      id text primary key, loja_id text not null references lojas(id) on delete cascade,
      escola text not null, turma text not null, itens text not null
    );
    create table if not exists acervo (
      chave text primary key, escola text not null, turma text not null, itens text not null
    );
    create table if not exists pagamentos (
      id text primary key, loja_id text references lojas(id) on delete set null, amount integer not null,
      status text not null, br_code text not null, qr_image text not null,
      created_at integer not null, expires_at integer not null
    );
    create index if not exists listas_loja on listas(loja_id);
    create index if not exists pedidos_loja on pedidos(loja_id, etapa);
    create index if not exists pagamentos_loja on pagamentos(loja_id);
  `);
  // Bancos criados antes das listas de escolas.
  for (const [tabela, coluna, tipo] of [['lojas', 'ajuda', 'integer not null default 0'], ['lojas', 'na_hora', 'integer not null default 0'], ['lojas', 'montagem', 'integer not null default 0'], ['lojas', 'horario', `text not null default ''`], ['lojas', 'cor', `text not null default 'azul'`], ['lojas', 'logo', 'integer not null default 0'], ['pedidos', 'origem', `text not null default ''`], ['precos', 'falta', 'integer not null default 0'], ['precos', 'marca_eco', `text not null default ''`], ['precos', 'marca_comp', `text not null default ''`], ['pedidos', 'balcao', 'integer not null default 0'], ['pedidos', 'avisado_em', 'integer'], ['pedidos', 'mudou_em', 'integer'], ['pedidos', 'cancelado_em', 'integer'], ['pedidos', 'cancelado_por', `text not null default ''`]]) {
    if (!db.prepare(`select 1 from pragma_table_info(?) where name=?`).get(tabela, coluna)) db.exec(`alter table ${tabela} add column ${coluna} ${tipo}`);
  }
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const transaction = (fn) => {
    db.exec('begin immediate');
    try { const v = fn(); db.exec('commit'); return v; } catch (err) { db.exec('rollback'); throw err; }
  };
  const abrir = (linha) => linha && { ...linha, itens: JSON.parse(linha.itens) };
  const gravar = (p) => run('update pedidos set etapa=?, familia=?, whatsapp=?, itens=?, erro=?, tentativas=?, pedido_em=?, enviado_em=?, confirmado_em=?, balcao=?, avisado_em=?, mudou_em=?, cancelado_em=?, cancelado_por=? where id=?',
    p.etapa, p.familia, p.whatsapp, JSON.stringify(p.itens), p.erro, p.tentativas, p.pedido_em, p.enviado_em, p.confirmado_em, p.balcao, p.avisado_em, p.mudou_em, p.cancelado_em, p.cancelado_por, p.id);
  /** Quem só muda o preço não diz nada sobre o estoque nem sobre a marca: sem eles, vale o que já estava guardado. */
  const guardarPreco = (lojaId, codigo, dado) => { const { nome, eco, comp, falta, marcas } = naOrdem(dado); return run('insert into precos (loja_id,codigo,nome,eco,comp,falta,marca_eco,marca_comp) values (?,?,?,?,?,?,?,?) on conflict(loja_id,codigo) do update set nome=excluded.nome, eco=excluded.eco, comp=excluded.comp, falta=coalesce(?,falta), marca_eco=coalesce(?,marca_eco), marca_comp=coalesce(?,marca_comp)', lojaId, codigo, nome, eco, comp, falta ? 1 : 0, marcas?.eco ?? '', marcas?.comp ?? '', falta === undefined ? null : Number(falta), marcas?.eco ?? null, marcas?.comp ?? null); };

  // Uma leitura interrompida por reinício não pode deixar a família esperando para sempre.
  run(`update lojas set leituras = max(0, leituras - (select count(*) from pedidos where loja_id=lojas.id and etapa='lendo'))`);
  run(`update pedidos set etapa='erro', erro='A leitura foi interrompida. Tente de novo.' where etapa='lendo'`);

  /** As listas que nós cadastramos ao montar uma loja servem para a próxima da mesma região. Vão só escola, turma e itens: nunca o preço. */
  const chaveDaLista = (l) => normal(`${l.escola}|${l.turma}`);
  const guardarNoAcervo = (l) => run('insert into acervo values (?,?,?,?) on conflict(chave) do update set escola=excluded.escola, turma=excluded.turma, itens=excluded.itens',
    chaveDaLista(l), l.escola, l.turma, JSON.stringify(l.itens.map(({ linha, codigo, nome, qtd, coletivo }) => ({ linha, codigo, nome, qtd, coletivo, tenho: false }))));
  const emMontagem = (lojaId) => Boolean(one('select montagem from lojas where id=?', lojaId)?.montagem);
  if (acervoNovo) for (const l of all('select x.* from listas x join lojas l on l.id=x.loja_id where l.montagem=1 order by x.rowid')) guardarNoAcervo(abrir(l));

  const api = {
    close: () => db.close(),
    /** Uma cópia inteira e coerente do banco, mesmo com o serviço em uso. */
    copia() {
      const pasta = mkdtempSync(join(tmpdir(), 'copia-'));
      try { const f = join(pasta, 'copia.db'); run('vacuum into ?', f); return readFileSync(f); } finally { rmSync(pasta, { recursive: true }); }
    },

    /** Devolve null se o e-mail já tem conta. */
    criarLoja({ nome, email = semEmailAinda(), senha, whatsapp, endereco, montagem = 0 }) {
      return transaction(() => {
        if (one('select 1 from lojas where email=?', email)) return null;
        const base = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'papelaria';
        let slug = base;
        for (let i = 2; one('select 1 from lojas where slug=?', slug); i++) slug = `${base}-${i}`;
        const id = novoId();
        run('insert into lojas (id,nome,email,senha,whatsapp,endereco,slug,envios,criado_em,montagem) values (?,?,?,?,?,?,?,?,?,?)', id, nome, email, senha, whatsapp, endereco, slug, ENVIOS_TESTE, Date.now(), montagem);
        return id;
      });
    },
    loja: (id) => one('select * from lojas where id=?', id),
    lojaPorEmail: (email) => one('select * from lojas where email=?', email),
    lojaPorSlug: (slug) => one('select * from lojas where slug=?', slug),
    mudarLoja: (id, { nome, whatsapp, endereco, horario = '' }) => run('update lojas set nome=?, whatsapp=?, endereco=?, horario=? where id=?', nome, whatsapp, endereco, horario, id),
    mudarCor: (id, cor) => run('update lojas set cor=? where id=?', cor, id),
    /** lojas.logo guarda quando a imagem mudou: entra no endereço dela, e o navegador busca a nova. Sem imagem, vale 0. */
    mudarLogo: (id, imagem) => transaction(() => {
      run('delete from logos where loja_id=?', id);
      if (imagem) run('insert into logos values (?,?,?)', id, imagem.tipo, imagem.bytes);
      run('update lojas set logo=? where id=?', imagem ? Date.now() : 0, id);
    }),
    logo: (id) => one('select tipo, bytes from logos where loja_id=?', id),
    /** A papelaria se cadastrou sozinha e pediu o cadastro das listas: guarda quando, e deixa a administração entrar até ela (ou nós) encerrar. */
    pedirAjuda: (id) => run('update lojas set ajuda=? where id=? and ajuda=0', Date.now(), id),
    encerrarAjuda: (id) => transaction(() => { run('update lojas set ajuda=0 where id=?', id); run(`delete from sessoes where loja_id=? and tipo='ajuda'`, id); }),
    responderNaHora: (id, sim) => run('update lojas set na_hora=? where id=?', sim ? 1 : 0, id),
    apagarLoja: (id) => run('delete from lojas where id=?', id),
    lojas: () => all(`select l.*, (select count(*) from pedidos p where p.loja_id=l.id and p.etapa in (${marcas(DA_LOJA)})) pedidos,
      (select count(*) from pedidos p where p.loja_id=l.id and p.confirmado_em is not null) confirmados,
      (select max(coalesce(p.pedido_em, p.criado_em)) from pedidos p where p.loja_id=l.id and p.etapa in (${marcas(DA_LOJA)})) ultimo,
      (select count(*) from listas x where x.loja_id=l.id) listas,
      (select count(*) from pagamentos g where g.loja_id=l.id and g.status='PAID') pagamentos
      from lojas l order by l.criado_em desc, l.rowid desc`, ...DA_LOJA, ...DA_LOJA),
    /** Para quem pagou fora do site. Não entra na receita. */
    liberarPlano: (id, ate) => run('update lojas set pago_ate=?, leituras=0 where id=?', ate, id),
    /** Desfaz só o que foi liberado à mão: um pagamento de verdade não é desfeito por aqui. */
    tirarPlano: (id) => run(`update lojas set pago_ate=null where id=? and not exists (select 1 from pagamentos where loja_id=? and status='PAID')`, id, id).changes === 1,
    receita: () => one(`select count(*) n, coalesce(sum(amount),0) total from pagamentos where status='PAID'`),

    addToken: (hash, lojaId, tipo, ms = SESSAO_DIAS * DAY) => run('insert into sessoes values (?,?,?,?)', hash, lojaId, tipo, Date.now() + ms),
    lojaDoToken: (hash, tipo) => one('select l.* from sessoes s join lojas l on l.id=s.loja_id where s.token=? and s.tipo=? and s.expira_em>?', hash, tipo, Date.now()),
    apagarToken: (hash) => run('delete from sessoes where token=?', hash),
    /** A mesma senha, guardada de um jeito mais forte: ninguém sai da conta. */
    reforcarSenha: (id, antes, senha) => run('update lojas set senha=? where id=? and senha=?', senha, id, antes),
    /** Trocar a senha encerra todas as sessões e links de redefinição, inclusive o acesso de quem montou a loja.
     * Devolve false se o e-mail já é de outra conta. */
    trocarSenha: (id, senha, email) => transaction(() => {
      if (email && one('select 1 from lojas where email=? and id<>?', email, id)) return false;
      run('update lojas set senha=?, montagem=0, email=coalesce(?,email) where id=?', senha, email ?? null, id); run('delete from sessoes where loja_id=?', id);
      return true;
    }),

    /** O catálogo inteiro, com os preços que a papelaria já informou. */
    precos(lojaId) {
      const tabela = Object.fromEntries(CATALOGO.map(({ id, nome }) => [id, { nome, eco: null, comp: null, falta: false }]));
      for (const { codigo, nome, eco, comp, falta, marca_eco, marca_comp } of all('select * from precos where loja_id=? order by nome', lojaId)) tabela[codigo] = { nome, eco, comp, falta: Boolean(falta), ...((marca_eco || marca_comp) && { marcas: { eco: marca_eco, comp: marca_comp } }) };
      return tabela;
    },
    guardarPrecos: (lojaId, lista) => transaction(() => { for (const [codigo, preco] of lista) guardarPreco(lojaId, codigo, preco); }),
    apagarPreco: (lojaId, codigo) => run('delete from precos where loja_id=? and codigo=?', lojaId, codigo),

    /** As listas prontas das escolas, na ordem em que a família procura. */
    listas: (lojaId) => porTurma(all('select * from listas where loja_id=?', lojaId).map(abrir)),
    lista: (lojaId, id) => abrir(one('select * from listas where loja_id=? and id=?', lojaId, id)),
    /** A mesma escola e turma substitui a lista anterior. Devolve o id da última. */
    guardarListas: (lojaId, novas) => transaction(() => {
      const nome = chaveDaLista; const nossa = emMontagem(lojaId); const antes = new Map(all('select * from listas where loja_id=?', lojaId).map((l) => [nome(l), l.id]));
      let id;
      for (const l of novas) {
        if (nossa) guardarNoAcervo(l);
        id = antes.get(nome(l));
        if (id) run('update listas set escola=?, turma=?, itens=? where id=?', l.escola, l.turma, JSON.stringify(l.itens), id);
        else { id = novoId(); antes.set(nome(l), id); run('insert into listas values (?,?,?,?,?)', id, lojaId, l.escola, l.turma, JSON.stringify(l.itens)); }
      }
      return id;
    }),
    /** Listas de escola em leitura: rascunhos com a origem "#Escola|Turma". Lidas, passam a "#id da lista" e guardam a foto por uns dias, para conferir. */
    leiturasDeLista: (lojaId) => all(`select id, etapa, erro, tentativas, substr(origem, 2) nome from pedidos where loja_id=? and origem like '#%' and etapa in ('lendo','erro') order by rowid`, lojaId),
    listaLida: (id, itens) => {
      const p = abrir(one(`select * from pedidos where id=? and etapa='lendo'`, id));
      if (!p) return;
      const [escola, turma] = p.origem.slice(1).split('|');
      run(`update pedidos set etapa='guardada', origem=? where id=?`, `#${api.guardarListas(p.loja_id, [{ escola, turma, itens }])}`, id);
    },
    fotoDaLista: (lojaId, listaId) => one(`select id from pedidos where loja_id=? and origem=? and etapa='guardada' order by rowid desc limit 1`, lojaId, `#${listaId}`),
    mudarLista: (lojaId, id, itens) => transaction(() => {
      const l = one('update listas set itens=? where loja_id=? and id=? returning escola, turma', JSON.stringify(itens), lojaId, id);
      if (l && emMontagem(lojaId)) guardarNoAcervo({ ...l, itens });
    }),
    acervo: () => porTurma(all('select * from acervo').map(abrir)),
    guardarNoAcervo: (listas) => transaction(() => listas.forEach(guardarNoAcervo)),
    tirarDoAcervo: (escola) => transaction(() => { for (const l of all('select chave, escola from acervo')) if (normal(l.escola) === normal(escola)) run('delete from acervo where chave=?', l.chave); }),
    apagarLista: (lojaId, id) => run('delete from listas where loja_id=? and id=?', lojaId, id),

    /** Gasta uma leitura da papelaria, ou devolve false se acabaram. */
    gastarLeitura: (lojaId, limite) => run('update lojas set leituras=leituras+1 where id=? and leituras<?', lojaId, limite).changes === 1,
    devolverLeitura: (lojaId) => run('update lojas set leituras=max(0,leituras-1) where id=?', lojaId),
    somarUso: (lojaId, { entrada, saida }) => run('update lojas set tokens_entrada=tokens_entrada+?, tokens_saida=tokens_saida+? where id=?', entrada, saida, lojaId),

    criarPedido: (lojaId, { itens = [], arquivos = [], origem = '', balcao = 0 }) => transaction(() => {
      const id = novoId();
      run('insert into pedidos (id,loja_id,etapa,itens,tentativas,criado_em,origem,balcao) values (?,?,?,?,?,?,?,?)', id, lojaId, arquivos.length ? 'lendo' : 'revisando', JSON.stringify(itens), arquivos.length ? 1 : 0, Date.now(), origem, balcao);
      arquivos.forEach(({ tipo, bytes }, n) => run('insert into arquivos values (?,?,?,?)', id, n, tipo, bytes));
      return id;
    }),
    pedido: (id) => abrir(one('select * from pedidos where id=?', id)),
    pedidos: (lojaId) => all(`select * from pedidos where loja_id=? and etapa in (${marcas(DA_LOJA)}) order by coalesce(pedido_em, criado_em), rowid`, lojaId, ...DA_LOJA).map(abrir),
    /** Muda o pedido só se ele ainda estiver em uma das etapas esperadas. `fn` devolve false para desistir. */
    mudar: (id, etapas, fn) => transaction(() => {
      const p = abrir(one('select * from pedidos where id=?', id));
      if (!p || !etapas.includes(p.etapa) || fn(p) === false) return null;
      gravar(p);
      return p;
    }),
    /** Primeiro envio de quem está no teste usa um dos orçamentos grátis. Devolve false se não há mais.
     * Resposta na hora: o pedido e o envio ficam com o mesmo horário. */
    enviar: (id, naHora = false) => transaction(() => {
      const p = abrir(one(`select * from pedidos where id=? and etapa='orcar'`, id));
      if (!p) return false;
      const loja = one('select * from lojas where id=?', p.loja_id);
      if (!pago(loja) && !p.enviado_em) {
        if (loja.envios < 1) return false;
        run('update lojas set envios=envios-1 where id=?', loja.id);
      }
      Object.assign(p, { etapa: 'enviado', enviado_em: Date.now(), avisado_em: null });
      if (naHora) p.pedido_em = p.enviado_em;
      gravar(p);
      return true;
    }),
    apagarPedido: (id) => run('delete from pedidos where id=?', id),
    arquivos: (id) => all('select n, tipo from arquivos where pedido_id=? order by n', id),
    arquivo: (id, n) => one('select * from arquivos where pedido_id=? and n=?', id, n),
    arquivosInteiros: (id) => all('select tipo, bytes from arquivos where pedido_id=? order by n', id),

    addPayment: (lojaId, p) => run('insert into pagamentos values (?,?,?,?,?,?,?,?)', p.id, lojaId, p.amount, 'PENDING', p.brCode, p.qrImage, Date.now(), p.expiresAt),
    payment: (id) => one('select * from pagamentos where id=?', id),
    paymentCount: (lojaId) => one('select count(*) n from pagamentos where loja_id=?', lojaId).n,
    pendingPayment: (lojaId) => one(`select * from pagamentos where loja_id=? and status='PENDING' order by created_at desc limit 1`, lojaId),
    setPaymentStatus: (id, status) => run('update pagamentos set status=? where id=?', status, id),
    /** Idempotente: o mesmo aviso de pagamento pode chegar várias vezes. As leituras do teste não contam no plano. */
    markPaid: (id, ate) => transaction(() => {
      if (run(`update pagamentos set status='PAID' where id=? and status<>'PAID'`, id).changes === 0) return false;
      run('update lojas set pago_ate=?, leituras=0 where id=(select loja_id from pagamentos where id=?)', ate, id);
      return true;
    }),

    purge(agora = Date.now()) {
      run('delete from sessoes where expira_em<?', agora);
      run(`delete from pedidos where etapa not in (${marcas(DA_LOJA)}) and criado_em<?`, ...DA_LOJA, agora - RASCUNHO_DIAS * DAY);
      run('delete from pedidos where criado_em<?', agora - GUARDAR_DIAS * DAY);
    },
  };
  return api;
}
