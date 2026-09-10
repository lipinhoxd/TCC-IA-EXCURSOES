// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../server/db/connection.ts';
import { migrate } from '../server/db/migrate.ts';
import { AuthService, digestToken, IDLE_TTL, RESET_TTL, SESSION_TTL } from '../server/auth/service.ts';
import { hashPassword, verifyPassword } from '../server/auth/password.ts';
import { birthDate, normalizeCpf, normalizeEmail, normalizePhone, registrationInput } from '../server/auth/validation.ts';
import { RateLimit } from '../server/http/rate-limit.ts';
import { httpConfig } from '../server/http/config.ts';
import { registration, syntheticCpf } from './auth-fixtures';

let db: DatabaseSync;
let auth: AuthService;
let clock: number;
let initialHash: string;
let deliveries: { email: string; token: string; expiresAt: number }[];
const login = () => auth.login({ email: registration.email, password: registration.password });
beforeAll(async () => { initialHash = await hashPassword(registration.password); });
beforeEach(() => {
  db = openDatabase(':memory:'); migrate(db);
  clock = Date.parse('2026-09-10T15:00:00Z'); deliveries = [];
  auth = new AuthService(db, { clock: () => clock, delivery: { deliver: (message) => { deliveries.push(message); } } });
  db.prepare("INSERT INTO users (id, full_name, cpf, birth_date, phone, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'passenger', 'active')")
    .run('seed', registration.fullName, registration.cpf, registration.birthDate, '+5511912345678', registration.email, initialHash);
});
afterEach(() => db.close());

describe('validação de cadastro', () => {
  it.each(['fullName', 'cpf', 'birthDate', 'phone', 'email', 'password'])('rejeita ausência de %s', (field) => {
    const input: Record<string, unknown> = { ...registration }; delete input[field];
    expect(() => registrationInput(input, clock)).toThrow();
  });
  it.each([
    ['fullName', '123'], ['cpf', '11111111111'], ['cpf', '12345678900'], ['email', 'sem-arroba'],
    ['email', 'a..b@example.invalid'], ['phone', '(00) 99999-9999'], ['phone', '123'], ['phone', '+1 2125551234'],
    ['birthDate', '2008-09-11'], ['birthDate', '2030-01-01'], ['birthDate', '2000-02-30'], ['password', 'curta'],
  ])('rejeita %s inválido: %s', (field, value) => {
    expect(() => registrationInput({ ...registration, [field!]: value }, clock)).toThrow();
  });
  it('calcula 18 anos por mês/dia no fuso brasileiro, incluindo aniversário bissexto', () => {
    expect(birthDate('2008-09-10', clock)).toBe('2008-09-10');
    expect(() => birthDate('2008-09-10', Date.parse('2026-09-10T01:00:00Z'))).toThrow();
    expect(() => birthDate('2008-02-29', Date.parse('2026-02-28T15:00:00Z'))).toThrow();
    expect(birthDate('2008-02-29', Date.parse('2026-03-01T15:00:00Z'))).toBe('2008-02-29');
  });
  it('normaliza CPF, e-mail e telefone sem confirmar titularidade', () => {
    const cpf = syntheticCpf();
    expect(normalizeCpf(`${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`)).toBe(cpf);
    expect(normalizeEmail('  SIMULADA@EXAMPLE.INVALID ')).toBe(registration.email);
    expect(normalizePhone(registration.phone)).toBe('+5511912345678');
    expect(normalizePhone('+55 (11) 3123-4567')).toBe('+551131234567');
  });
});

describe('cadastro, senha e autenticação', () => {
  it('cadastra passageiro ativo com hash e resposta pública sem segredos', async () => {
    const user = await auth.register({ ...registration, cpf: syntheticCpf('000000002'), email: 'outra@example.invalid' });
    expect(user.role).toBe('passenger'); expect(user.status).toBe('active');
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
    expect(row?.password_hash).toMatch(/^scrypt\$131072\$8\$1\$/);
    expect(row?.password_hash).not.toBe(registration.password);
    expect(await verifyPassword(registration.password, row?.password_hash)).toBe(true);
    expect(JSON.stringify(user)).not.toMatch(/password|hash|token|secret/i);
  });
  it('usa salts diferentes e rejeita senha incorreta', async () => {
    const other = await hashPassword(registration.password);
    expect(other).not.toBe(initialHash);
    expect(await verifyPassword('senha incorreta simulada', initialHash)).toBe(false);
  });
  it.each(['cpf', 'email'])('rejeita %s duplicado', async (field) => {
    const input = { ...registration, cpf: syntheticCpf('000000002'), email: 'nova@example.invalid' };
    if (field === 'cpf') input.cpf = registration.cpf; else input.email = registration.email.toUpperCase();
    await expect(auth.register(input)).rejects.toMatchObject({ status: 409 });
  });
  it('rejeita papel administrativo fornecido no cadastro', async () => {
    await expect(auth.register({ ...registration, role: 'admin' })).rejects.toMatchObject({ status: 400 });
  });
  it('aceita login normalizado e não diferencia conta inexistente, senha inválida ou conta suspensa', async () => {
    expect((await auth.login({ email: registration.email.toUpperCase(), password: registration.password })).user.id).toBe('seed');
    const expected = { status: 401, message: 'E-mail ou senha inválidos.' };
    await expect(auth.login({ email: 'ausente@example.invalid', password: registration.password })).rejects.toMatchObject(expected);
    await expect(auth.login({ email: registration.email, password: 'outra senha simulada' })).rejects.toMatchObject(expected);
    db.prepare("UPDATE users SET status = 'suspended' WHERE id = 'seed'").run();
    await expect(login()).rejects.toMatchObject(expected);
  });
});

describe('sessão, autorização e perfil', () => {
  it('persiste somente hash, suporta outra instância e invalida no logout', async () => {
    const session = await login();
    expect(db.prepare('SELECT token_hash FROM auth_sessions').get()?.token_hash).toBe(digestToken(session.token));
    expect(JSON.stringify(db.prepare('SELECT * FROM auth_sessions').all())).not.toContain(session.token);
    expect(new AuthService(db, { clock: () => clock }).authenticate(session.token).id).toBe('seed');
    auth.logout(session.token);
    expect(() => auth.authenticate(session.token)).toThrow('Autenticação necessária');
  });
  it('rejeita sessão ausente, adulterada, expirada por inatividade e por limite absoluto', async () => {
    expect(() => auth.authenticate(undefined)).toThrow();
    const first = await login();
    expect(() => auth.authenticate('x'.repeat(43))).toThrow();
    clock += IDLE_TTL;
    expect(() => auth.authenticate(first.token)).toThrow();
    const second = await login();
    clock += SESSION_TTL;
    expect(() => auth.authenticate(second.token)).toThrow();
  });
  it('renova identificador no login e invalida sessão anterior', async () => {
    const first = await login();
    const second = await auth.login({ email: registration.email, password: registration.password }, first.token);
    expect(second.token).not.toBe(first.token);
    expect(() => auth.authenticate(first.token)).toThrow();
    expect(auth.authenticate(second.token).id).toBe('seed');
  });
  it('valida papel no servidor e revoga sessão após mudança de papel ou estado', async () => {
    const first = await login();
    expect(() => auth.requireAdmin(first.token)).toThrow('Acesso não permitido');
    db.prepare("UPDATE users SET role = 'admin' WHERE id = 'seed'").run();
    expect(() => auth.authenticate(first.token)).toThrow();
    const admin = await login(); expect(auth.requireAdmin(admin.token).role).toBe('admin');
    db.prepare("UPDATE users SET status = 'disabled' WHERE id = 'seed'").run();
    expect(() => auth.authenticate(admin.token)).toThrow();
  });
  it('consulta/atualiza somente o próprio perfil e mantém identificadores', async () => {
    const { token } = await login();
    const user = auth.updateProfile(token, { fullName: 'Novo Nome Simulado', phone: '(21) 92345-6789' });
    expect(user).toMatchObject({ id: 'seed', fullName: 'Novo Nome Simulado', phone: '+5521923456789', cpf: registration.cpf, email: registration.email });
    expect(() => auth.updateProfile(token, { phone: '123' })).toThrow();
  });
  it.each(['role', 'status', 'id', 'cpf', 'birthDate', 'email', 'password', 'password_hash'])('rejeita alteração de %s', async (field) => {
    const { token } = await login();
    expect(() => auth.updateProfile(token, { [field]: 'forbidden' })).toThrow('Campo não permitido');
    expect(db.prepare("SELECT role FROM users WHERE id = 'seed'").get()?.role).toBe('passenger');
  });
});

describe('recuperação interna', () => {
  it('responde genericamente, guarda somente digest e não devolve token', () => {
    const existing = auth.requestRecovery({ email: registration.email });
    expect(auth.requestRecovery({ email: 'ausente@example.invalid' })).toEqual(existing);
    expect(auth.requestRecovery({ email: 'inválido' })).toEqual(existing);
    expect(deliveries).toHaveLength(1);
    const token = deliveries[0]!.token;
    expect(db.prepare('SELECT token_hash FROM password_reset_tokens').get()?.token_hash).toBe(digestToken(token));
    expect(JSON.stringify(existing)).not.toContain(token);
    expect(JSON.stringify(db.prepare('SELECT * FROM audit_events').all())).not.toMatch(/scrypt|simulada@example|frase simulada/);
  });
  it('redefine senha uma única vez e revoga todas as sessões', async () => {
    const session = await login();
    auth.requestRecovery({ email: registration.email });
    const token = deliveries[0]!.token;
    await auth.resetPassword({ token, password: 'nova frase simulada 456' });
    expect(() => auth.authenticate(session.token)).toThrow();
    expect(db.prepare('SELECT * FROM password_reset_tokens').all()).toEqual([]);
    await expect(auth.resetPassword({ token, password: 'nova frase simulada 789' })).rejects.toMatchObject({ status: 400 });
    await expect(login()).rejects.toMatchObject({ status: 401 });
    expect((await auth.login({ email: registration.email, password: 'nova frase simulada 456' })).user.id).toBe('seed');
  });
  it('expira tokens e substitui pedido anterior', async () => {
    auth.requestRecovery({ email: registration.email }); const first = deliveries[0]!.token;
    auth.requestRecovery({ email: registration.email }); const second = deliveries[1]!.token;
    expect(second).not.toBe(first);
    await expect(auth.resetPassword({ token: first, password: registration.password })).rejects.toMatchObject({ status: 400 });
    clock += RESET_TTL;
    await expect(auth.resetPassword({ token: second, password: registration.password })).rejects.toMatchObject({ status: 400 });
  });
  it('permite apenas um consumo em redefinições concorrentes', async () => {
    auth.requestRecovery({ email: registration.email });
    const results = await Promise.allSettled([
      auth.resetPassword({ token: deliveries[0]!.token, password: registration.password }),
      auth.resetPassword({ token: deliveries[0]!.token, password: registration.password }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });
  it('funciona sem provedor e não expõe falha de entrega', () => {
    const noDelivery = new AuthService(db, { clock: () => clock });
    expect(noDelivery.requestRecovery({ email: registration.email })).toHaveProperty('message');
    const failing = new AuthService(db, { clock: () => clock, delivery: { deliver: () => { throw new Error('simulated'); } } });
    expect(failing.requestRecovery({ email: registration.email })).toHaveProperty('message');
    expect(db.prepare('SELECT * FROM password_reset_tokens').all()).toEqual([]);
  });
});

describe('configuração e limitação de tentativas', () => {
  it('rejeita produção sem HTTPS e usa cookie protegido em produção', () => {
    expect(() => httpConfig({ NODE_ENV: 'production' })).toThrow();
    expect(() => httpConfig({ NODE_ENV: 'production', APP_ORIGIN: 'http://example.invalid' })).toThrow();
    expect(httpConfig({ NODE_ENV: 'production', APP_ORIGIN: 'https://example.invalid' })).toMatchObject({ secureCookies: true, cookieName: '__Host-excursion_session' });
    expect(httpConfig({})).toMatchObject({ secureCookies: false });
  });
  it('limita tentativas e libera após a janela', () => {
    const limiter = new RateLimit(() => clock);
    limiter.check('synthetic', 1, 1000);
    expect(() => limiter.check('synthetic', 1, 1000)).toThrow();
    clock += 1000; expect(() => limiter.check('synthetic', 1, 1000)).not.toThrow();
  });
});
