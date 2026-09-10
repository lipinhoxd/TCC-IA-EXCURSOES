// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { Server } from 'node:http';
import { openDatabase } from '../server/db/connection.ts';
import { migrate } from '../server/db/migrate.ts';
import { AuthService } from '../server/auth/service.ts';
import { hashPassword } from '../server/auth/password.ts';
import { createAuthServer } from '../server/http/app.ts';
import { httpConfig } from '../server/http/config.ts';
import { registration, syntheticCpf } from './auth-fixtures';

let db: DatabaseSync;
let server: Server;
let base: string;
let hash: string;
let recoveryToken: string;
const origin = 'https://app.example.invalid';
beforeAll(async () => { hash = await hashPassword(registration.password); });
beforeEach(async () => {
  db = openDatabase(':memory:'); migrate(db); recoveryToken = '';
  db.prepare("INSERT INTO users (id, full_name, cpf, birth_date, phone, email, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')")
    .run('seed', registration.fullName, registration.cpf, registration.birthDate, '+5511912345678', registration.email, hash);
  server = createAuthServer(new AuthService(db, { delivery: { deliver: ({ token }) => { recoveryToken = token; } } }),
    httpConfig({ NODE_ENV: 'production', APP_ORIGIN: origin }));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server unavailable');
  base = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close();
});
function send(path: string, method = 'GET', body?: unknown, cookie?: string, headers: Record<string, string> = {}) {
  const options: RequestInit = { method, headers: { Origin: origin, 'X-Requested-With': 'excursion-web', 'Content-Type': 'application/json', ...headers } };
  if (cookie) (options.headers as Record<string, string>).Cookie = cookie;
  if (body !== undefined) options.body = JSON.stringify(body);
  return fetch(base + path, options);
}
async function login(): Promise<{ response: Response; cookie: string }> {
  const response = await send('/api/auth/login', 'POST', { email: registration.email, password: registration.password });
  return { response, cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '' };
}

describe('API real em socket local', () => {
  it('cadastra, autentica, consulta perfil e encerra cookie sem expor hash/token no JSON', async () => {
    const created = await send('/api/auth/register', 'POST', { ...registration, cpf: syntheticCpf('000000002'), email: 'nova@example.invalid' });
    expect(created.status).toBe(201); expect(await created.text()).not.toMatch(/password|hash|token/i);
    const { response, cookie } = await login();
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toMatch(/^__Host-excursion_session=/);
    for (const attribute of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/', 'Max-Age=28800']) expect(response.headers.get('set-cookie')).toContain(attribute);
    expect(await response.text()).not.toMatch(/password|hash|token/i);
    const profile = await send('/api/me', 'GET', undefined, cookie);
    expect(profile.status).toBe(200); expect(profile.headers.get('cache-control')).toBe('no-store');
    expect((await profile.json() as { user: { id: string } }).user.id).toBe('seed');
    const updated = await send('/api/me', 'PATCH', { fullName: 'Nome Editado Simulado' }, cookie);
    expect(updated.status).toBe(200);
    const logout = await send('/api/auth/logout', 'POST', {}, cookie);
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await send('/api/me', 'GET', undefined, cookie)).status).toBe(401);
  });
  it('protege perfil/admin sem sessão e rejeita promoção pelo cliente', async () => {
    expect((await send('/api/me')).status).toBe(401);
    expect((await send('/api/admin/access')).status).toBe(401);
    const { cookie } = await login();
    expect((await send('/api/admin/access', 'GET', undefined, cookie, { 'X-Role': 'admin' })).status).toBe(403);
    expect((await send('/api/me', 'PATCH', { role: 'admin' }, cookie)).status).toBe(400);
    expect((await send('/api/me', 'PATCH', { id: 'another-user' }, cookie)).status).toBe(400);
    expect((await send('/api/auth/register', 'POST', { ...registration, role: 'admin' })).status).toBe(400);
    db.prepare("UPDATE users SET role = 'admin' WHERE id = 'seed'").run();
    expect((await send('/api/me', 'GET', undefined, cookie)).status).toBe(401);
    const admin = await login();
    expect((await send('/api/admin/access', 'GET', undefined, admin.cookie)).status).toBe(200);
  });
  it('recusa CSRF, conteúdo inadequado, JSON inválido, corpo excessivo e URLs desconhecidas', async () => {
    const body = { email: registration.email };
    expect((await send('/api/auth/recovery', 'POST', body, undefined, { Origin: 'https://evil.invalid' })).status).toBe(403);
    expect((await send('/api/auth/recovery', 'POST', body, undefined, { 'X-Requested-With': '' })).status).toBe(403);
    expect((await send('/api/auth/recovery', 'POST', body, undefined, { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await send('/api/me', 'GET', undefined, undefined, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    const invalid = await fetch(base + '/api/auth/register', { method: 'POST', headers: { Origin: origin, 'X-Requested-With': 'excursion-web', 'Content-Type': 'application/json' }, body: '{' });
    expect(invalid.status).toBe(400);
    expect((await send('/api/auth/register', 'POST', { data: 'x'.repeat(17000) })).status).toBe(413);
    expect((await send('/server/db/connection.ts')).status).toBe(404);
    expect((await send('/data/excursoes.sqlite')).status).toBe(404);
  });
  it('não enumera contas no login ou recuperação e só aceita token interno uma vez', async () => {
    const wrong = await send('/api/auth/login', 'POST', { email: registration.email, password: 'senha simulada inválida' });
    const missing = await send('/api/auth/login', 'POST', { email: 'ausente@example.invalid', password: registration.password });
    expect(wrong.status).toBe(401); expect(missing.status).toBe(401);
    expect(await wrong.json()).toEqual(await missing.json());
    const known = await send('/api/auth/recovery', 'POST', { email: registration.email });
    const absent = await send('/api/auth/recovery', 'POST', { email: 'ausente@example.invalid' });
    expect(known.status).toBe(202); expect(absent.status).toBe(202);
    const text = await known.text(); expect(text).toBe(await absent.text()); expect(text).not.toContain(recoveryToken);
    const reset = { token: recoveryToken, password: 'nova senha de teste simulada' };
    expect((await send('/api/auth/reset', 'POST', reset)).status).toBe(200);
    expect((await send('/api/auth/reset', 'POST', reset)).status).toBe(400);
  });
  it('limita pedidos de recuperação sem aceitar IP forjado do cliente', async () => {
    for (let index = 0; index < 5; index++) {
      expect((await send('/api/auth/recovery', 'POST', { email: 'ausente@example.invalid' }, undefined, { 'X-Forwarded-For': `192.0.2.${index}` })).status).toBe(202);
    }
    const limited = await send('/api/auth/recovery', 'POST', { email: 'ausente@example.invalid' });
    expect(limited.status).toBe(429); expect(limited.headers.get('retry-after')).toBe('900');
  });
});
