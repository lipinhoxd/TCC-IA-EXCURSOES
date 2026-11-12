// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { Server } from 'node:http';
import { openDatabase } from '../server/db/connection.ts';
import { migrate } from '../server/db/migrate.ts';
import { createAuthServer } from '../server/http/app.ts';
import { httpConfig } from '../server/http/config.ts';
import { digestToken } from '../server/auth/service.ts';
import { adminToken, passengerToken, excursionFixture, tripInput } from './excursion-fixtures';
import type { ExcursionResult } from '../src/excursions/types';

let db: DatabaseSync;
let server: Server;
let base: string;
const origin = 'https://app.example.invalid';
const route = '/api/admin/excursions';
beforeEach(async () => {
  db = openDatabase(':memory:'); migrate(db);
  const { auth, service } = excursionFixture(db);
  server = createAuthServer(auth, httpConfig({ NODE_ENV: 'production', APP_ORIGIN: origin }), service);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Servidor indisponível');
  base = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); db.close(); });
function send(path = route, method = 'GET', body?: unknown, token = adminToken, headers: Record<string, string> = {}) {
  const options: RequestInit = { method, headers: { Origin: origin, 'X-Requested-With': 'excursion-web', 'Content-Type': 'application/json', Cookie: `__Host-excursion_session=${token}`, ...headers } };
  if (body !== undefined) options.body = JSON.stringify(body);
  return fetch(base + path, options);
}
describe('API administrativa de excursões', () => {
  it('cria, localiza, edita e persiste somente excursão com sessão administrativa real', async () => {
    const created = await send(route, 'POST', tripInput); expect(created.status).toBe(201);
    const first = ((await created.json()) as ExcursionResult).excursion!;
    const list = await send(); expect(await list.json()).toEqual({ excursions: [{ id: first.id, name: tripInput.name, status: 'draft' }] });
    const read = await send(`${route}/${first.id}`); expect(read.status).toBe(200);
    expect(read.headers.get('cache-control')).toBe('no-store');
    expect(await read.text()).not.toMatch(/password_hash|token_hash|administrative_notes/);
    const updated = await send(`${route}/${first.id}`, 'PATCH', { expectedUpdatedAt: first.updatedAt, name: 'Editada pela API' });
    expect(updated.status).toBe(200);
    expect(db.prepare('SELECT name FROM excursions WHERE id = ?').get(first.id)?.name).toBe('Editada pela API');
    expect(db.prepare('SELECT count(*) AS n FROM audit_events').get()?.n).toBe(2);
  });
  it.each([['', 401], [passengerToken, 403], ['invalid', 401]] as const)('rejeita acesso sem autorização (%s)', async (token, expected) => {
    for (const [path, method, body] of [[route, 'GET', undefined], [`${route}/missing`, 'GET', undefined], [route, 'POST', tripInput], [`${route}/missing`, 'PATCH', { name: 'Alterar' }]] as const) {
      const response = await send(path, method, body, token, { 'X-Role': 'admin' });
      expect(response.status).toBe(expected);
      expect(await response.text()).not.toContain(tripInput.name);
    }
    expect(db.prepare('SELECT count(*) AS n FROM excursions').get()?.n).toBe(0);
  });
  it.each(['expired', 'suspended', 'demoted', 'logout'])('revalida sessão/conta: %s', async (state) => {
    if (state === 'expired') db.prepare('UPDATE auth_sessions SET idle_expires_at = created_at + 1 WHERE token_hash = ?').run(digestToken(adminToken));
    if (state === 'suspended') db.prepare("UPDATE users SET status = 'suspended' WHERE id = 'admin'").run();
    if (state === 'demoted') db.prepare("UPDATE users SET role = 'passenger' WHERE id = 'admin'").run();
    if (state === 'logout') await send('/api/auth/logout', 'POST', {});
    expect((await send()).status).toBe(401);
    expect((await send(route, 'POST', tripInput)).status).toBe(401);
  });
  it('preserva proteção de origem, cabeçalho, JSON e tamanho', async () => {
    expect((await send(route, 'POST', tripInput, adminToken, { Origin: 'https://evil.invalid' })).status).toBe(403);
    expect((await send(route, 'POST', tripInput, adminToken, { 'X-Requested-With': '' })).status).toBe(403);
    expect((await send(route, 'POST', tripInput, adminToken, { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await send(route, 'GET', undefined, adminToken, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    expect((await send(route, 'POST', { ...tripInput, description: 'x'.repeat(17000) })).status).toBe(413);
    const malformed = await fetch(base + route, { method: 'POST', headers: { Origin: origin, 'X-Requested-With': 'excursion-web', 'Content-Type': 'application/json', Cookie: `__Host-excursion_session=${adminToken}` }, body: '{' });
    expect(malformed.status).toBe(400);
    expect(db.prepare('SELECT count(*) AS n FROM excursions').get()?.n).toBe(0);
  });
  it('retorna 400, 404 e 409 sem vazar erros SQL', async () => {
    expect((await send(route, 'POST', { ...tripInput, capacity: -1 })).status).toBe(400);
    expect((await send(`${route}/missing`)).status).toBe(404);
    expect((await send(`${route}/missing`, 'PATCH', { name: 'Não criar' })).status).toBe(404);
    const created = ((await (await send(route, 'POST', tripInput)).json()) as ExcursionResult).excursion!;
    const stale = await send(`${route}/${created.id}`, 'PATCH', { expectedUpdatedAt: 1, name: 'Outro' });
    expect(stale.status).toBe(409); expect(await stale.text()).not.toMatch(/SQLITE|SELECT|UPDATE/);
    expect((await send(`${route}/${created.id}`, 'PATCH', { expectedUpdatedAt: created.updatedAt, capacity: 1.5 })).status).toBe(400);
  });
  it('não expõe consulta pública, exclusão, publicação ou fluxos posteriores', async () => {
    for (const [path, method] of [['/api/excursions', 'GET'], [route, 'DELETE'], [`${route}/missing/publish`, 'POST'], ['/api/reservations', 'POST'], ['/api/payments', 'POST']]) {
      expect((await send(path, method)).status).toBe(404);
    }
  });
});
