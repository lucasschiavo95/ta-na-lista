import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promisify } from 'node:util';
import { scrypt } from 'node:crypto';
import { checkPassword, hashPassword, senhaAntiga } from '../src/auth.js';
import { subir } from './_apoio.mjs';

test('a senha guardada do jeito antigo continua valendo e é reforçada ao entrar, sem tirar ninguém da conta', async () => {
  const a = await subir(); const ana = await a.loja('ana@loja.com'); const guardada = () => a.db.lojaPorEmail('ana@loja.com').senha;
  assert.equal(senhaAntiga(guardada()), false); assert.match(guardada(), /^3\./);
  const sal = Buffer.alloc(16, 7); const senha = 'uma senha de antes';
  const antiga = `${sal.toString('base64')}.${(await promisify(scrypt)(senha, sal, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })).toString('base64')}`;
  a.db.reforcarSenha(ana.id, guardada(), antiga);
  assert.equal((await a.visita.post('/entrar', { email: 'ana@loja.com', senha: 'errada mesmo' })).status, 401); assert.equal(guardada(), antiga, 'senha errada não muda nada');
  for (let i = 0; i < 2; i++) { assert.equal((await a.visita.post('/entrar', { email: 'ana@loja.com', senha })).status, 303); assert.match(guardada(), /^3\./); }
  assert.equal((await ana.get('/painel')).status, 200, 'quem já estava dentro continua');
  assert.equal(await checkPassword('outra', await hashPassword(senha)), false); assert.equal(await checkPassword(senha, undefined), false); a.close();
});

test('página grande vai comprimida, e arquivo que não mudou não é baixado de novo', async () => {
  const a = await subir(); const pede = (u, h) => fetch(a.base + u, { headers: h });
  const com = await pede('/', { 'accept-encoding': 'gzip' }); assert.equal(com.headers.get('content-encoding'), 'gzip'); assert.match(com.headers.get('vary'), /accept-encoding/); const inteira = await com.text();
  const sem = await pede('/', { 'accept-encoding': 'identity' }); assert.equal(sem.headers.get('content-encoding'), null); assert.equal(await sem.text(), inteira);
  for (const u of ['/app.js', '/estilo.css', '/fonts/lexend.woff2']) {
    const r = await pede(u); const etag = r.headers.get('etag'); await r.arrayBuffer(); assert.ok(etag, u);
    const de = await pede(u, { 'if-none-match': etag }); assert.equal(de.status, 304, u); assert.equal((await de.arrayBuffer()).byteLength, 0);
    const mudou = await pede(u, { 'if-none-match': 'W/"outro"' }); assert.equal(mudou.status, 200, u); await mudou.arrayBuffer();
  }
  a.close();
});

test('toda página que aparece na busca tem título próprio e descrição', async () => {
  const a = await subir(); const titulos = new Set();
  for (const u of ['/', '/exemplo/', '/criar-conta', '/privacidade', '/termos']) {
    const t = await a.visita.texto(u); assert.doesNotMatch(t, /name="robots" content="noindex"/, u); assert.match(t, /<meta name="description" content="[^"]{60,170}">/, u); titulos.add(/<title>([^<]+)/.exec(t)[1]);
  }
  assert.equal(titulos.size, 5); a.close();
});
