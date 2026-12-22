// O serviço completo sem internet: leitura e Pix de mentira, dados em memória.
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { hashPassword } from '../src/auth.js';
import { createApp } from '../src/app.js';
import { lerListas, lerTexto, precificar } from '../src/logica.js';

const LISTA = '2 cadernos universitários 96 folhas\n1 caderno de desenho grande\n1 caixa de lápis de cor 24 cores\n4 lápis preto nº 2\n2 borrachas brancas\n1 tesoura sem ponta\n2 colas em bastão\n500 folhas de sulfite A4\n1 atlas geográfico\n4 rolos de papel higiênico';
const PRECOS = { 'caderno-1': [1390, 2790], 'caderno-desenho': [990, 1990], 'lapis-cor-24': [1990, 4990], 'lapis-preto': [90, 250], borracha: [120, 390], tesoura: [490, 1490], 'cola-bastao': [290, 990], sulfite: [2790, 3490], estojo: [1490, 4990], mochila: [7990, 19990], agenda: [1990, 4490] };
const SEGUNDOS = 12;

const config = loadConfig({ PORT: process.env.PORT, ADMIN_PASSWORD: 'senha-da-demonstracao', CONTACT_EMAIL: 'contato@exemplo.com.br', SELLER_NAME: 'Tá na Lista (demonstração)' });
const db = openDb(':memory:');
const id = db.criarLoja({ nome: 'Papelaria Girassol', email: 'loja@exemplo.com', senha: await hashPassword('papelaria123'), whatsapp: '11955550100', endereco: 'Rua das Flores, 100' });
const nomes = db.precos(id);
db.guardarPrecos(id, Object.entries(PRECOS).map(([c, [eco, comp]]) => [c, { nome: nomes[c].nome, eco, comp }]));
db.guardarListas(id, lerListas(`# Colégio Exemplo do Bairro | 3º ano
2 cadernos universitários 96 folhas
1 caderno de desenho grande
1 lápis de cor 24 cores
4 lápis preto
2 borrachas
1 tesoura sem ponta
2 colas em bastão
# Colégio Exemplo do Bairro | 4º ano
3 cadernos universitários 96 folhas
1 estojo
1 agenda escolar
6 lápis preto
1 atlas geográfico
# Escola Modelo | 1º ano
1 caderno de desenho grande
1 lápis de cor 24 cores
2 borrachas
1 tesoura sem ponta
1 mochila`).listas);
db.responderNaHora(id, true);
const semear = (familia, texto, extra = {}) => db.mudar(db.criarPedido(id, { itens: lerTexto(texto) }), ['revisando'], (p) => { Object.assign(p, { etapa: 'orcar', familia, whatsapp: '11955550101', pedido_em: Date.now(), itens: precificar(p.itens, db.precos(id)) }, extra); });
semear('Juliana', '3 cadernos brochurão\n1 estojo\n2 borrachas\n1 tesoura\n1 flauta doce');
semear('Renata', '1 mochila\n1 agenda\n6 lápis preto', { etapa: 'separar', enviado_em: Date.now(), confirmado_em: Date.now() });

const criados = new Map();
const payments = {
  async createPix({ amount }) { const pix = `demo_${criados.size + 1}`; criados.set(pix, Date.now()); return { id: pix, amount, brCode: 'CODIGO-PIX-DE-DEMONSTRACAO-NAO-PAGUE', qrImage: '', expiresAt: Date.now() + 3_600_000 }; },
  status: async (pix) => (Date.now() - criados.get(pix) > SEGUNDOS * 1000 ? 'PAID' : 'PENDING'),
};
const leitor = async () => { await new Promise((ok) => { setTimeout(ok, 2500); }); return { itens: lerTexto(LISTA), uso: { entrada: 0, saida: 0 } }; };
const { server } = createApp({ config, db, leitor, payments });
server.listen(config.port, '127.0.0.1', () => console.log(`Demonstração em http://localhost:${config.port}
Papelaria: loja@exemplo.com, senha papelaria123. Família: http://localhost:${config.port}/l/papelaria-girassol
Qualquer foto vira a mesma lista de exemplo. O Pix é aprovado sozinho depois de ${SEGUNDOS} segundos.
Administração em /admin: usuário admin, senha senha-da-demonstracao`));
