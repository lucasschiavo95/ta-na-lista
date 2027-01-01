export function loadConfig(env = process.env) {
  // Só os números, com DDD. Um número errado não derruba o site: o contato volta a ser só o e-mail.
  const zap = (env.CONTACT_WHATSAPP ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const inteiro = (nome, padrao, minimo) => {
    const n = Number(env[nome] || padrao);
    if (!Number.isInteger(n) || n < minimo) throw new Error(`${nome} precisa ser um número inteiro, no mínimo ${minimo}`);
    return n;
  };
  if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length < 16) throw new Error('ADMIN_PASSWORD precisa ter pelo menos 16 caracteres');
  if (env.PUBLIC_URL && !/^https?:\/\/[^/]+\/*$/.test(env.PUBLIC_URL)) throw new Error('PUBLIC_URL precisa ser só o endereço, como https://tanalista.com.br');
  if (env.STRIPE_SECRET_KEY && !env.PUBLIC_URL) throw new Error('Com STRIPE_SECRET_KEY, preencha também PUBLIC_URL');
  const fim = env.SEASON_END || '2027-03-31';
  const seasonEnd = /^\d{4}-\d\d-\d\d$/.test(fim) ? Date.parse(`${fim}T23:59:59-03:00`) : NaN;
  if (Number.isNaN(seasonEnd)) throw new Error('SEASON_END precisa ser uma data, como 2027-03-31');
  return {
    port: Number(env.PORT || 3000),
    dbPath: env.DB_PATH || './ta-na-lista.db',
    priceCents: inteiro('PRICE_CENTS', 49000, 100),
    listasDoPacote: inteiro('SETUP_LISTS', 20, 1),
    seasonEnd,
    leiturasTeste: inteiro('READS_TRIAL', 15, 0),
    leiturasPlano: inteiro('READS_PLAN', 300, 0),
    publicUrl: (env.PUBLIC_URL ?? '').replace(/\/+$/, ''),
    contactEmail: env.CONTACT_EMAIL ?? '',
    contactWhatsapp: /^[1-9]\d{9,10}$/.test(zap) ? zap : '',
    sellerName: env.SELLER_NAME ?? '',
    adminPassword: env.ADMIN_PASSWORD ?? '',
    stripeKey: env.STRIPE_SECRET_KEY ?? '',
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET ?? '',
    abacatePayKey: env.ABACATEPAY_API_KEY ?? '',
    webhookSecret: env.ABACATEPAY_WEBHOOK_SECRET ?? '',
    anthropicKey: env.ANTHROPIC_API_KEY ?? '',
    aiModel: env.AI_MODEL || 'claude-opus-5-6',
    // O cabeçalho em que a hospedagem escreve o endereço de quem acessa. Sem ele, todas as famílias pareceriam uma só e dividiriam o mesmo limite.
    trustProxy: { 1: 'x-forwarded-for', 'x-real-ip': 'x-real-ip' }[env.TRUST_PROXY || (env.RAILWAY_PROJECT_ID ? 'x-real-ip' : '')] ?? '',
  };
}
