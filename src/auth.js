import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const COST = { N: 32768, r: 8, maxmem: 64 * 1024 * 1024 };

export const newToken = () => randomBytes(32).toString('base64url');
/** No banco fica só o resumo: quem ler o banco não consegue usar a sessão. */
export const tokenHash = (token) => createHash('sha256').update(String(token)).digest('hex');

// Mínimo da OWASP para 32 MB de memória: três passadas. As senhas de antes têm uma só e não trazem o número na frente.
const PASSADAS = 3;
const derivar = (password, salt, p) => derive(password.normalize('NFKC'), salt, 32, { ...COST, p });

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${PASSADAS}.${salt.toString('base64')}.${(await derivar(password, salt, PASSADAS)).toString('base64')}`;
}
export const senhaAntiga = (stored) => !String(stored).startsWith(`${PASSADAS}.`);
const DUMMY = `${PASSADAS}.${Buffer.alloc(16).toString('base64')}.${Buffer.alloc(32).toString('base64')}`;
/** Sem conta, ou com a senha guardada do jeito antigo, gasta o mesmo tempo: a demora não revela quais e-mails existem. */
export async function checkPassword(password, stored) {
  const partes = (stored ?? DUMMY).split('.'); const p = partes.length === 3 ? Number(partes.shift()) : 1;
  const [salt, key] = partes.map((s) => Buffer.from(s, 'base64'));
  const certa = timingSafeEqual(await derivar(password, salt, p), key) && Boolean(stored);
  if (p < PASSADAS) await derivar(password, salt, PASSADAS - p);
  return certa;
}

/** Confere o conteúdo do arquivo, não o nome. */
export function tipoDeArquivo(bytes) {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
