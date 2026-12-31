import { chownSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { createLeitor } from './leitor.js';
import { createAbacatePay, createPayments, createStripe } from './payments.js';
import { createApp } from './app.js';

const config = loadConfig();
// Só no contêiner: o disco chega como root. Entrega a pasta ao usuário comum e larga o root de vez.
if (process.env.RUN_AS && process.getuid?.() === 0) {
  const [uid, gid] = ['-u', '-g'].map((o) => Number(execFileSync('id', [o, process.env.RUN_AS])));
  const pasta = dirname(config.dbPath);
  for (const f of [pasta, ...readdirSync(pasta).filter((n) => n.startsWith('ta-na-lista.db')).map((n) => join(pasta, n))]) chownSync(f, uid, gid);
  process.setgroups([gid]); process.setgid(gid); process.setuid(uid);
}
const db = openDb(config.dbPath);
const payments = createPayments({
  stripe: config.stripeKey ? createStripe({ apiKey: config.stripeKey, retorno: `${config.publicUrl}/pago` }) : null,
  abacate: config.abacatePayKey ? createAbacatePay({ apiKey: config.abacatePayKey }) : null,
});
const leitor = config.anthropicKey ? createLeitor({ apiKey: config.anthropicKey, model: config.aiModel }) : null;
const { server } = createApp({ config, db, leitor, payments });

if (!leitor) console.warn('ANTHROPIC_API_KEY ausente: as famílias só conseguem digitar a lista.');
if (!payments) console.warn('STRIPE_SECRET_KEY e ABACATEPAY_API_KEY ausentes: ninguém consegue pagar.');
if (!config.adminPassword) console.warn('ADMIN_PASSWORD ausente: o painel /admin está desligado, e você não poderá redefinir senhas.');
if (!config.publicUrl) console.warn('PUBLIC_URL ausente: preencha ao publicar, para os links e o cookie de login ficarem corretos.');
if (process.env.CONTACT_WHATSAPP && !config.contactWhatsapp) console.warn('CONTACT_WHATSAPP inválido: escreva o DDD e o número.');
if (!config.contactEmail) console.warn('CONTACT_EMAIL ausente: as papelarias não terão como falar com você.');

server.listen(config.port, '0.0.0.0', () => console.log(`Tá na Lista na porta ${config.port}`));
for (const sinal of ['SIGTERM', 'SIGINT']) {
  process.on(sinal, () => {
    server.close(() => { db.close(); process.exit(0); });
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
