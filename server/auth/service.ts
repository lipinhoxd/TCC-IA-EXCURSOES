import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { transaction } from '../db/connection.ts';
import { AuthError } from './errors.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { normalizeEmail, normalizeName, normalizePhone, objectInput, passwordInput, registrationInput } from './validation.ts';

export const SESSION_TTL = 8 * 60 * 60 * 1000;
export const IDLE_TTL = 30 * 60 * 1000;
export const RESET_TTL = 20 * 60 * 1000;
export const RESET_MESSAGE = 'Se houver uma conta elegível, as instruções poderão ser enviadas pelo canal configurado.';
export const digestToken = (token: string): string => createHash('sha256').update(token).digest('hex');
const opaqueToken = (): string => randomBytes(32).toString('base64url');
const isToken = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const publicColumns = 'id, full_name AS fullName, cpf, birth_date AS birthDate, phone, email, role, status, created_at AS createdAt, updated_at AS updatedAt';

export interface PublicUser {
  id: string; fullName: string; cpf: string; birthDate: string; phone: string; email: string;
  role: 'passenger' | 'admin'; status: string; createdAt: number; updatedAt: number;
}
export interface RecoveryDelivery {
  // Porta interna confiável: nunca implementar como log ou resposta HTTP.
  deliver(message: { email: string; token: string; expiresAt: number }): void;
}

export class AuthService {
  private readonly db: DatabaseSync;
  private readonly clock: () => number;
  private readonly delivery: RecoveryDelivery | undefined;
  constructor(db: DatabaseSync, options: { clock?: () => number; delivery?: RecoveryDelivery } = {}) {
    this.db = db;
    this.clock = options.clock ?? Date.now;
    this.delivery = options.delivery;
  }

  private audit(id: string, operation: string): void {
    this.db.prepare('INSERT INTO audit_events (id, actor_user_id, entity_type, entity_id, operation, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, 'user', id, operation, this.clock());
  }

  private profile(id: string): PublicUser {
    const user = this.db.prepare(`SELECT ${publicColumns} FROM users WHERE id = ? AND status = 'active'`).get(id);
    if (!user) throw new AuthError(401, 'Autenticação necessária.');
    return user as unknown as PublicUser;
  }

  async register(value: unknown): Promise<PublicUser> {
    const input = registrationInput(value, this.clock());
    const passwordHash = await hashPassword(input.password);
    const id = randomUUID();
    return transaction(this.db, () => {
      if (this.db.prepare('SELECT id FROM users WHERE cpf = ? OR email = ? COLLATE NOCASE').get(input.cpf, input.email)) {
        throw new AuthError(409, 'Não foi possível cadastrar com os dados informados.');
      }
      this.db.prepare(`INSERT INTO users (id, full_name, cpf, birth_date, phone, email, password_hash, role, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'passenger', 'active')`)
        .run(id, input.fullName, input.cpf, input.birthDate, input.phone, input.email, passwordHash);
      this.audit(id, 'account.registered');
      return this.profile(id);
    });
  }

  async login(value: unknown, previousToken?: string): Promise<{ user: PublicUser; token: string }> {
    let email: string;
    let password: string;
    try {
      const input = objectInput(value, ['email', 'password']);
      email = normalizeEmail(input.email);
      password = passwordInput(input.password, false);
    } catch { throw new AuthError(401, 'E-mail ou senha inválidos.'); }
    const record = this.db.prepare('SELECT id, password_hash FROM users WHERE email = ? COLLATE NOCASE').get(email);
    const matches = await verifyPassword(password, record?.password_hash);
    if (!matches || !record) throw new AuthError(401, 'E-mail ou senha inválidos.');
    return transaction(this.db, () => {
      // Revalida após o hash assíncrono: reset/suspensão concorrente invalida login antigo.
      const current = this.db.prepare("SELECT id FROM users WHERE id = ? AND password_hash = ? AND status = 'active'")
        .get(record.id!, record.password_hash!);
      if (!current) throw new AuthError(401, 'E-mail ou senha inválidos.');
      const now = this.clock();
      this.db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ? OR idle_expires_at <= ?').run(now, now);
      if (previousToken) this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(digestToken(previousToken));
      const token = opaqueToken();
      this.db.prepare('INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at, idle_expires_at) VALUES (?, ?, ?, ?, ?)')
        .run(digestToken(token), current.id!, now, now + SESSION_TTL, now + IDLE_TTL);
      this.audit(String(current.id), 'session.created');
      return { user: this.profile(String(current.id)), token };
    });
  }

  authenticate(token: unknown): PublicUser {
    if (!isToken(token)) throw new AuthError(401, 'Autenticação necessária.');
    const now = this.clock();
    const row = this.db.prepare(`SELECT s.user_id, s.expires_at FROM auth_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND s.idle_expires_at > ? AND u.status = 'active'`)
      .get(digestToken(token), now, now);
    if (!row) throw new AuthError(401, 'Autenticação necessária.');
    this.db.prepare('UPDATE auth_sessions SET idle_expires_at = ? WHERE token_hash = ?')
      .run(Math.min(Number(row.expires_at), now + IDLE_TTL), digestToken(token));
    return this.profile(String(row.user_id));
  }

  requireAdmin(token: unknown): PublicUser {
    const user = this.authenticate(token);
    if (user.role !== 'admin') throw new AuthError(403, 'Acesso não permitido.');
    return user;
  }

  logout(token: unknown): void {
    if (!isToken(token)) return;
    transaction(this.db, () => {
      const row = this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ? RETURNING user_id').get(digestToken(token));
      if (row) this.audit(String(row.user_id), 'session.ended');
    });
  }

  updateProfile(token: unknown, value: unknown): PublicUser {
    return transaction(this.db, () => {
      const user = this.authenticate(token);
      const input = objectInput(value, ['fullName', 'phone']);
      if (Object.keys(input).length === 0) throw new AuthError(400, 'Informe um campo para atualizar.');
      const fullName = input.fullName === undefined ? user.fullName : normalizeName(input.fullName);
      const phone = input.phone === undefined ? user.phone : normalizePhone(input.phone);
      this.db.prepare('UPDATE users SET full_name = ?, phone = ? WHERE id = ?').run(fullName, phone, user.id);
      this.audit(user.id, 'profile.updated');
      return this.profile(user.id);
    });
  }

  requestRecovery(value: unknown): { message: string } {
    const input = objectInput(value, ['email']);
    let email: string;
    try { email = normalizeEmail(input.email); } catch { return { message: RESET_MESSAGE }; }
    const token = opaqueToken();
    const hash = digestToken(token);
    const now = this.clock();
    const user = transaction(this.db, () => {
      this.db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ?').run(now);
      const row = this.db.prepare("SELECT id, email FROM users WHERE email = ? COLLATE NOCASE AND status = 'active'").get(email);
      if (!row) return undefined;
      this.db.prepare(`INSERT INTO password_reset_tokens (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at, expires_at = excluded.expires_at`)
        .run(hash, row.id!, now, now + RESET_TTL);
      this.audit(String(row.id), 'recovery.requested');
      return row;
    });
    if (user && this.delivery) {
      try { this.delivery.deliver({ email: String(user.email), token, expiresAt: now + RESET_TTL }); }
      catch { this.db.prepare('DELETE FROM password_reset_tokens WHERE token_hash = ?').run(hash); }
    }
    return { message: RESET_MESSAGE };
  }

  async resetPassword(value: unknown): Promise<{ message: string }> {
    const input = objectInput(value, ['token', 'password']);
    const password = passwordInput(input.password);
    if (!isToken(input.token)) throw new AuthError(400, 'Token inválido ou expirado.');
    const token = input.token;
    const hash = await hashPassword(password);
    transaction(this.db, () => {
      const row = this.db.prepare(`SELECT t.user_id FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = ? AND t.expires_at > ? AND u.status = 'active'`).get(digestToken(token), this.clock());
      if (!row) throw new AuthError(400, 'Token inválido ou expirado.');
      this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id!);
      // Trigger invalida todas as sessões e tokens do usuário atomicamente.
      this.audit(String(row.user_id), 'password.reset');
    });
    return { message: 'Senha redefinida. Entre com a nova senha.' };
  }
}
