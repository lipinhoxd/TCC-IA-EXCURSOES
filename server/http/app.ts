import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { AuthService, SESSION_TTL } from '../auth/service.ts';
import { AuthError } from '../auth/errors.ts';
import type { HttpConfig } from './config.ts';
import { RateLimit } from './rate-limit.ts';
import type { ExcursionService } from '../excursions/service.ts';

function sessionCookie(config: HttpConfig, token: string, maxAge: number): string {
  return `${config.cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${config.secureCookies ? '; Secure' : ''}`;
}

function tokenFrom(request: IncomingMessage, config: HttpConfig): string | undefined {
  const cookies = (request.headers.cookie ?? '').split(';').map((part) => part.trim());
  const matching = cookies.filter((cookie) => cookie.startsWith(`${config.cookieName}=`));
  if (matching.length !== 1) return undefined;
  return matching[0]?.slice(config.cookieName.length + 1);
}

function send(response: ServerResponse, code: number, value: unknown): void {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function readJson(request: IncomingMessage): Promise<unknown> {
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers['content-type'] ?? '')) {
    request.resume();
    throw new AuthError(415, 'Envie application/json.');
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let overflow = false;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 16384) {
        overflow = true;
        chunks.length = 0;
        reject(new AuthError(413, 'Corpo da solicitação muito grande.'));
      } else if (!overflow) chunks.push(chunk);
    });
    request.on('end', () => {
      if (overflow) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown); }
      catch { reject(new AuthError(400, 'JSON inválido.')); }
    });
    request.on('error', () => reject(new AuthError(400, 'Solicitação incompleta.')));
  });
}

export function createAuthServer(auth: AuthService, config: HttpConfig, excursions?: ExcursionService) {
  const limiter = new RateLimit();
  let inFlight = 0;
  const server = createServer({ maxHeaderSize: 16384 }, (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (config.secureCookies) response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const handle = async () => {
      if (++inFlight > 32) throw new AuthError(503, 'Serviço ocupado. Tente novamente em instantes.');
      const method = request.method ?? '';
      const path = request.url ?? '';
      const ip = request.socket.remoteAddress ?? 'unknown'; // Nunca confiar em X-Forwarded-For público.
      limiter.check(`all:${ip}`, 300, 60 * 1000);
      if (request.headers['sec-fetch-site'] === 'cross-site') throw new AuthError(403, 'Origem não permitida.');
      const token = tokenFrom(request, config);
      if (method === 'GET' && path === '/api/me') return send(response, 200, { user: auth.authenticate(token) });
      if (method === 'GET' && path === '/api/admin/access') {
        auth.requireAdmin(token);
        return send(response, 200, { allowed: true });
      }
      const excursionRoute = /^\/api\/admin\/excursions(?:\/([^/?#]+))?$/.exec(path);
      if (excursions && excursionRoute) {
        // Autoriza antes de ler corpo ou consultar o registro; o serviço revalida na transação.
        auth.requireAdmin(token);
        const id = excursionRoute[1];
        if (method === 'GET') return send(response, 200, id ? { excursion: excursions.get(token, id) } : { excursions: excursions.list(token) });
        if ((method !== 'POST' || id) && (method !== 'PATCH' || !id)) throw new AuthError(404, 'Recurso não encontrado.');
        if (request.headers.origin !== config.origin || request.headers['x-requested-with'] !== 'excursion-web') throw new AuthError(403, 'Origem não permitida.');
        const value = await readJson(request);
        return send(response, id ? 200 : 201, { excursion: id ? excursions.update(token, id, value) : excursions.create(token, value) });
      }
      const routes = ['/api/auth/register', '/api/auth/login', '/api/auth/logout', '/api/auth/recovery', '/api/auth/reset'];
      if (!(method === 'POST' && routes.includes(path)) && !(method === 'PATCH' && path === '/api/me')) {
        throw new AuthError(404, 'Recurso não encontrado.');
      }
      if (request.headers.origin !== config.origin || request.headers['x-requested-with'] !== 'excursion-web') {
        throw new AuthError(403, 'Origem não permitida.');
      }
      const limits: Record<string, number> = { '/api/auth/login': 20, '/api/auth/register': 10, '/api/auth/recovery': 5, '/api/auth/reset': 10 };
      if (limits[path]) limiter.check(`${path}:${ip}`, limits[path]);
      const value = await readJson(request);
      if (path === '/api/auth/register') return send(response, 201, { user: await auth.register(value) });
      if (path === '/api/auth/login') {
        const result = await auth.login(value, token);
        response.setHeader('Set-Cookie', sessionCookie(config, result.token, SESSION_TTL / 1000));
        return send(response, 200, { user: result.user });
      }
      if (path === '/api/auth/logout') {
        auth.logout(token);
        response.setHeader('Set-Cookie', sessionCookie(config, '', 0));
        return send(response, 200, { message: 'Sessão encerrada.' });
      }
      if (path === '/api/me') return send(response, 200, { user: auth.updateProfile(token, value) });
      if (path === '/api/auth/recovery') {
        const result = auth.requestRecovery(value);
        await delay(150); // Mesmo piso de resposta para conta inexistente ou entrega indisponível.
        return send(response, 202, result);
      }
      const result = await auth.resetPassword(value);
      response.setHeader('Set-Cookie', sessionCookie(config, '', 0));
      return send(response, 200, result);
    };
    void handle().catch((error: unknown) => {
      if (response.destroyed || response.writableEnded) return;
      if (error instanceof AuthError) {
        if (error.status === 429) response.setHeader('Retry-After', '900');
        send(response, error.status, { message: error.message });
      } else {
        // Não registrar request, corpos, tokens, identificadores ou erro SQL.
        console.error('Falha interna na API de acesso.');
        send(response, 500, { message: 'Não foi possível concluir a solicitação.' });
      }
    }).finally(() => { inFlight--; });
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.timeout = 15000;
  server.keepAliveTimeout = 5000;
  return server;
}
