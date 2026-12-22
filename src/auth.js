import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const newToken = () => randomBytes(32).toString('base64url');
/** No banco fica só o resumo: quem ler o banco não consegue usar a sessão. */
export const tokenHash = (token) => createHash('sha256').update(String(token)).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${(await derive(password.normalize('NFKC'), salt, 32, COST)).toString('base64')}`;
}
const DUMMY = `${Buffer.alloc(16).toString('base64')}.${Buffer.alloc(32).toString('base64')}`;
/** Sem conta, gasta o mesmo tempo: a demora não revela quais e-mails existem. */
export async function checkPassword(password, stored) {
  const [salt, key] = (stored ?? DUMMY).split('.').map((s) => Buffer.from(s, 'base64'));
  return timingSafeEqual(await derive(password.normalize('NFKC'), salt, 32, COST), key) && Boolean(stored);
}

/** Confere o conteúdo do arquivo, não o nome. */
export function tipoDeArquivo(bytes) {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
