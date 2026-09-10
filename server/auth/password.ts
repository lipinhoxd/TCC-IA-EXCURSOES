import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { AuthError } from './errors.ts';

const N = 131072;
const r = 8;
const p = 1;
let running = 0;

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  // Limita memória de hashes concorrentes sem fila ilimitada.
  if (running >= 2) throw new AuthError(503, 'Serviço ocupado. Tente novamente em instantes.');
  running++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, { N, r, p, maxmem: 160 * 1024 * 1024 }, (error, key) => {
        if (error) reject(error); else resolve(key);
      });
    });
  } finally { running--; }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${N}$${r}$${p}$${salt.toString('hex')}$${key.toString('hex')}`;
}

// Contas inexistentes/hashes legados inválidos também pagam o custo do scrypt.
const dummy = `scrypt$${N}$${r}$${p}$${randomBytes(16).toString('hex')}$${randomBytes(64).toString('hex')}`;

export async function verifyPassword(password: string, encoded: unknown): Promise<boolean> {
  const valid = typeof encoded === 'string' && /^scrypt\$131072\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(encoded);
  const parts = (valid ? encoded : dummy).split('$');
  const key = await derive(password, Buffer.from(parts[4]!, 'hex'));
  return timingSafeEqual(key, Buffer.from(parts[5]!, 'hex')) && valid;
}
