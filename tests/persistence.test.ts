// @vitest-environment node
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, transaction } from '../server/db/connection.ts';
import { migrate } from '../server/db/migrate.ts';

let db: DatabaseSync;
const temporaryDirectories: string[] = [];
const now = 1800000000000;

function temporaryDirectory(): string {
  const path = mkdtempSync(join(tmpdir(), 'agt002-'));
  temporaryDirectories.push(path);
  return path;
}

// Identificadores SQL vêm exclusivamente das fixtures deste arquivo; valores são parametrizados.
function insert(table: string, values: Record<string, SQLInputValue>): void {
  const columns = Object.keys(values);
  db.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`)
    .run(...Object.values(values));
}

const user = {
  id: 'user-1', full_name: 'Pessoa Simulada', cpf: '00000000000',
  birth_date: '1990-01-01', phone: '00000000000', email: 'simulado@example.invalid',
  password_hash: 'SIMULATED_HASH_NOT_USABLE_FOR_AUTHENTICATION',
};
const excursion = {
  id: 'trip-1', name: 'Excursão simulada', description: '',
  starts_at: now + 10000, ends_at: now + 20000, capacity: 1, full_price_cents: 10001,
};
const reservation = {
  id: 'reservation-1', user_id: 'user-1', excursion_id: 'trip-1',
  payment_mode: 'full', amount_cents: 10001,
};
const payment = { id: 'payment-1', reservation_id: 'reservation-1', installment: 'full', amount_cents: 10001 };
const hold = { id: 'hold-1', excursion_id: 'trip-1', reservation_id: 'reservation-1', created_at: now, expires_at: now + 1000 };
const refund = { id: 'refund-1', reservation_id: 'reservation-1', reason: 'Motivo simulado', percentage_basis_points: 5000, amount_cents: 5000 };

beforeEach(() => {
  db = openDatabase(':memory:');
  migrate(db);
  insert('users', user);
  insert('excursions', excursion);
  insert('reservations', reservation);
});

afterEach(() => {
  db.close();
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('migrations e persistência', () => {
  it('cria as sete entidades e reaplica sem perder dados', () => {
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name))
      .toEqual(expect.arrayContaining(['users', 'excursions', 'reservations', 'payments', 'seat_holds', 'refunds', 'audit_events', 'schema_migrations']));
    expect(migrate(db)).toBe(0);
    expect(db.prepare('SELECT email FROM users').get()?.email).toBe(user.email);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
  });

  it('persiste após fechar e reabrir arquivo', () => {
    const path = join(temporaryDirectory(), 'test.sqlite');
    const first = openDatabase(path);
    try {
      migrate(first);
      first.prepare('INSERT INTO audit_events (id, entity_type, entity_id, operation) VALUES (?, ?, ?, ?)')
        .run('event-1', 'excursion', 'historical-id', 'technical-test');
    } finally { first.close(); }
    const second = openDatabase(path);
    try {
      expect(migrate(second)).toBe(0);
      expect(second.prepare('SELECT operation FROM audit_events').get()?.operation).toBe('technical-test');
    } finally { second.close(); }
  });

  it('detecta alteração ou remoção de migration já aplicada', () => {
    const directory = temporaryDirectory();
    for (const name of readdirSync(new URL('../server/db/migrations/', import.meta.url))) {
      writeFileSync(join(directory, name), readFileSync(new URL(`../server/db/migrations/${name}`, import.meta.url)));
    }
    writeFileSync(join(directory, '001_initial.sql'), '-- altered');
    expect(() => migrate(db, directory)).toThrow('Migration alterada');
    expect(() => migrate(db, temporaryDirectory())).toThrow('Histórico');
  });

  it('reverte DDL e histórico quando uma migration falha', () => {
    const directory = temporaryDirectory();
    const names = readdirSync(new URL('../server/db/migrations/', import.meta.url));
    for (const name of names) writeFileSync(join(directory, name), readFileSync(new URL(`../server/db/migrations/${name}`, import.meta.url)));
    writeFileSync(join(directory, '999_broken.sql'), 'CREATE TABLE should_rollback (id INTEGER); INVALID SQL;');
    expect(() => migrate(db, directory)).toThrow();
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'should_rollback'").get()).toBeUndefined();
    expect(db.prepare('SELECT count(*) AS total FROM schema_migrations').get()?.total).toBe(names.length);
  });

  it('atualiza timestamp e reverte operações em conjunto', () => {
    const previous = db.prepare('SELECT updated_at FROM users').get()?.updated_at;
    transaction(db, () => db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run('Novo nome simulado', user.id));
    expect(Number(db.prepare('SELECT updated_at FROM users').get()?.updated_at)).toBeGreaterThan(Number(previous));
    expect(() => transaction(db, () => {
      db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run('Não persistir', user.id);
      insert('payments', { ...payment, reservation_id: 'missing' });
    })).toThrow();
    expect(db.prepare('SELECT full_name FROM users').get()?.full_name).toBe('Novo nome simulado');
  });

  it('serializa escritores em duas conexões sem confirmar ocupação automaticamente', () => {
    const path = join(temporaryDirectory(), 'concurrency.sqlite');
    const first = openDatabase(path);
    const second = openDatabase(path);
    try {
      migrate(first);
      second.exec('PRAGMA busy_timeout = 1');
      transaction(first, () => {
        expect(() => transaction(second, () => 1)).toThrow(/locked/);
      });
      expect(transaction(second, () => 2)).toBe(2);
    } finally { first.close(); second.close(); }
  });

  it.each(['', './data/database.txt', './public/test.sqlite', './dist/test.sqlite', './src/test.sqlite', './TCC/test.sqlite'])('rejeita caminho inseguro: %s', (path) => {
    expect(() => openDatabase(path)).toThrow();
  });
});

describe('unicidade e integridade', () => {
  it('rejeita CPF repetido e e-mail repetido com variação ASCII de caixa', () => {
    expect(() => insert('users', { ...user, id: 'user-2', email: 'outra@example.invalid' })).toThrow(/UNIQUE/);
    expect(() => insert('users', { ...user, id: 'user-2', cpf: '11111111111', email: user.email.toUpperCase() })).toThrow(/UNIQUE/);
  });

  it.each([
    ['CPF não canônico', 'users', { ...user, id: 'bad', cpf: '000.000.000-00', email: 'outro@example.invalid' }],
    ['data inexistente', 'users', { ...user, id: 'bad', cpf: '11111111111', email: 'outro@example.invalid', birth_date: '2000-02-30' }],
    ['usuário inexistente', 'reservations', { ...reservation, id: 'bad', user_id: 'missing' }],
    ['excursão inexistente', 'reservations', { ...reservation, id: 'bad', excursion_id: 'missing' }],
    ['reserva obrigatória no pagamento', 'payments', { ...payment, reservation_id: null }],
    ['reserva inexistente no reembolso', 'refunds', { ...refund, reservation_id: 'missing' }],
    ['capacidade zero', 'excursions', { ...excursion, id: 'bad', capacity: 0 }],
    ['capacidade fracionária', 'excursions', { ...excursion, id: 'bad', capacity: 1.5 }],
    ['valor negativo', 'payments', { ...payment, amount_cents: -1 }],
    ['valor fracionário', 'payments', { ...payment, amount_cents: 1.5 }],
    ['valor acima do inteiro seguro', 'payments', { ...payment, amount_cents: 9007199254740992 }],
    ['fim antes do início', 'excursions', { ...excursion, id: 'bad', ends_at: 0 }],
    ['parcelamento sem prazo', 'excursions', { ...excursion, id: 'bad', allows_installments: 1 }],
    ['reserva parcelada sem prazo', 'reservations', { ...reservation, id: 'bad', payment_mode: 'two_installments' }],
    ['retenção sem expiração', 'seat_holds', { ...hold, expires_at: null }],
    ['expiração antes da criação', 'seat_holds', { ...hold, expires_at: now - 1 }],
    ['estado desconhecido', 'seat_holds', { ...hold, status: 'unknown' }],
    ['conversão sem reserva', 'seat_holds', { ...hold, reservation_id: null, status: 'converted' }],
    ['percentual fora do limite', 'refunds', { ...refund, percentage_basis_points: 10001 }],
    ['pagamento confirmado sem data', 'payments', { ...payment, status: 'confirmed' }],
    ['reembolso processado sem data', 'refunds', { ...refund, status: 'processed' }],
    ['cancelamento sem data', 'reservations', { ...reservation, id: 'bad', status: 'cancelled' }],
    ['referência externa sem provedor', 'payments', { ...payment, external_id: 'simulated' }],
    ['JSON inválido', 'excursions', { ...excursion, id: 'bad', presentation_json: '{' }],
  ] satisfies [string, string, Record<string, SQLInputValue>][])('rejeita %s', (_label, table, values) => {
    expect(() => insert(table, values)).toThrow();
  });

  it('impede apagar pais referenciados', () => {
    expect(() => db.prepare('DELETE FROM users WHERE id = ?').run(user.id)).toThrow(/FOREIGN KEY/);
    expect(() => db.prepare('DELETE FROM excursions WHERE id = ?').run(excursion.id)).toThrow(/FOREIGN KEY/);
    insert('payments', payment);
    expect(() => db.prepare('DELETE FROM reservations WHERE id = ?').run(reservation.id)).toThrow(/FOREIGN KEY/);
  });

  it('garante vínculo da retenção à mesma excursão e do reembolso à mesma reserva do pagamento', () => {
    insert('excursions', { ...excursion, id: 'trip-2' });
    insert('reservations', { ...reservation, id: 'reservation-2', excursion_id: 'trip-2' });
    insert('payments', payment);
    expect(() => insert('seat_holds', { ...hold, excursion_id: 'trip-2' })).toThrow(/FOREIGN KEY/);
    expect(() => insert('refunds', { ...refund, reservation_id: 'reservation-2', payment_id: 'payment-1' })).toThrow(/FOREIGN KEY/);
  });

  it('preserva relações 1:N, dinheiro exato e histórico com ator opcional', () => {
    insert('reservations', { ...reservation, id: 'reservation-2', payment_mode: 'two_installments', second_installment_due_at: now });
    insert('payments', { ...payment, installment: 'first', amount_cents: 5000 });
    insert('payments', { ...payment, id: 'payment-2', installment: 'second', amount_cents: 5001 });
    insert('refunds', { ...refund, payment_id: payment.id });
    insert('refunds', { ...refund, id: 'refund-2' });
    insert('seat_holds', hold);
    insert('seat_holds', { ...hold, id: 'hold-2', reservation_id: null, checkout_reference: 'checkout-simulated' });
    insert('audit_events', { id: 'audit-1', entity_type: 'reservation', entity_id: reservation.id, operation: 'test', actor_user_id: user.id });
    insert('audit_events', { id: 'audit-2', entity_type: 'reservation', entity_id: reservation.id, operation: 'test-system' });
    expect(db.prepare('SELECT sum(amount_cents) AS total FROM payments WHERE reservation_id = ?').get(reservation.id)?.total).toBe(10001);
    expect(db.prepare('SELECT count(*) AS total FROM reservations WHERE user_id = ? AND excursion_id = ?').get(user.id, excursion.id)?.total).toBe(2);
    expect(db.prepare('SELECT count(*) AS total FROM refunds WHERE reservation_id = ?').get(reservation.id)?.total).toBe(2);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('evita retenção ativa duplicada sem impedir histórico', () => {
    insert('seat_holds', hold);
    expect(() => insert('seat_holds', { ...hold, id: 'hold-2' })).toThrow(/UNIQUE/);
    db.prepare("UPDATE seat_holds SET status = 'expired' WHERE id = ?").run(hold.id);
    insert('seat_holds', { ...hold, id: 'hold-2' });
  });

  it('evita duplicação de referência externa no mesmo provedor', () => {
    insert('payments', { ...payment, provider: 'simulated', external_id: 'event-1' });
    expect(() => insert('payments', { ...payment, id: 'payment-2', provider: 'simulated', external_id: 'event-1' })).toThrow(/UNIQUE/);
    insert('payments', { ...payment, id: 'payment-2', provider: 'other-simulated', external_id: 'event-1' });
  });
});
