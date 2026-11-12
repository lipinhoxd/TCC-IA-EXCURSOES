// @vitest-environment node
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../server/db/connection.ts';
import { migrate } from '../server/db/migrate.ts';
import { ExcursionService } from '../server/excursions/service.ts';
import { AuthService } from '../server/auth/service.ts';
import { instantFor, TIMEZONE } from '../server/excursions/validation.ts';
import { adminToken, passengerToken, excursionFixture, tripInput } from './excursion-fixtures';

let db: DatabaseSync;
let service: ExcursionService;
beforeEach(() => { db = openDatabase(':memory:'); migrate(db); service = excursionFixture(db).service; });
afterEach(() => db.close());
function created() { return service.create(adminToken, tripInput); }

describe('cadastro e edição administrativa', () => {
  it('cria rascunho, preserva centavo ímpar e persiste campos e auditoria', () => {
    const result = created();
    expect(result).toMatchObject({ ...tripInput, status: 'draft', timezone: TIMEZONE, commercialEditable: true });
    const row = db.prepare('SELECT * FROM excursions WHERE id = ?').get(result.id)!;
    expect(row.departure_at).toBe(Date.parse('2030-06-15T09:00:00Z'));
    expect(row.second_installment_due_at).toBe(Date.parse('2030-06-15T02:59:59Z'));
    expect(row.full_price_cents).toBe(10001);
    const event = db.prepare("SELECT * FROM audit_events WHERE entity_type = 'excursion'").get()!;
    expect(event.actor_user_id).toBe('admin');
    expect(JSON.parse(String(event.details_json))).toMatchObject({ before: null, after: { id: result.id, name: tripInput.name } });
    expect(service.list(adminToken)).toEqual([{ id: result.id, name: tripInput.name, status: 'draft' }]);
    for (const table of ['reservations', 'payments', 'seat_holds', 'refunds']) expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n).toBe(0);
  });
  it('permite integral sem vencimento e não calcula/cobra parcelas', () => {
    expect(service.create(adminToken, { ...tripInput, allowsInstallments: false, secondInstallmentDueDate: null })).toMatchObject({ allowsInstallments: false, secondInstallmentDueDate: null });
  });
  it.each([
    { name: '' }, { description: ' ' }, { eventLocation: '' }, { boardingPoint: '' },
    { capacity: 0 }, { capacity: -1 }, { capacity: 1.5 }, { capacity: '30' }, { capacity: Number.MAX_SAFE_INTEGER + 1 },
    { fullPriceCents: 0 }, { fullPriceCents: -1 }, { fullPriceCents: 100.5 }, { fullPriceCents: Number.MAX_SAFE_INTEGER + 1 },
    { startDate: '2030-02-30' }, { endDate: '2030-06-14' }, { startDate: '1969-01-01' },
    { departureLocal: '2030-06-17T08:00' }, { departureLocal: '2030-06-15T25:00' },
    { secondInstallmentDueDate: null }, { secondInstallmentDueDate: '2030-06-15' },
    { allowsInstallments: 'true' }, { allowsInstallments: false },
    { imageUrl: 'javascript:alert(1)' }, { imageUrl: 'https://res.cloudinary.com.evil.invalid/image/upload/x' },
    { imageUrl: 'https://user:secret@res.cloudinary.com/x/image/upload/x' }, { imageUrl: 'http://res.cloudinary.com/x/image/upload/x' },
    { imageUrl: '' }, { name: 'x'.repeat(251) }, { status: 'published' }, { administrativeNotes: 'não autorizado' },
  ])('rejeita entrada inválida %j sem escrita', (changes) => {
    expect(() => service.create(adminToken, { ...tripInput, ...changes })).toThrow();
    expect(db.prepare('SELECT count(*) AS n FROM excursions').get()?.n).toBe(0);
    expect(db.prepare('SELECT count(*) AS n FROM audit_events').get()?.n).toBe(0);
  });
  it.each([null, [], {}, 'texto', { name: 'Incompleta' }])('rejeita objeto incompleto/inválido %j', (input) => {
    expect(() => service.create(adminToken, input)).toThrow();
  });
  it('permite igualdade entre datas do evento e valida horas inexistentes pelo fuso', () => {
    expect(service.create(adminToken, { ...tripInput, endDate: tripInput.startDate })).toMatchObject({ endDate: tripInput.startDate });
    expect(() => instantFor('2018-11-04T00:30:00')).toThrow('inexistente');
  });
  it('edita parcialmente, revalida dependências e rejeita versão antiga', () => {
    const before = created();
    const after = service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, name: 'Novo nome', capacity: 40, fullPriceCents: 20003 });
    expect(after).toMatchObject({ name: 'Novo nome', capacity: 40, fullPriceCents: 20003, imageUrl: tripInput.imageUrl });
    expect(after.updatedAt).toBeGreaterThan(before.updatedAt);
    expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, name: 'Antigo' })).toThrow('mudou');
    expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: after.updatedAt, departureLocal: '2030-06-14T06:00' })).toThrow('vencimento');
    expect(service.get(adminToken, before.id)).toEqual(after);
    expect(db.prepare('SELECT count(*) AS n FROM audit_events').get()?.n).toBe(2);
  });
  it('desabilita duas parcelas removendo prazo; atualização sem mudança é idempotente', () => {
    const before = created();
    const after = service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, allowsInstallments: false, secondInstallmentDueDate: null });
    expect(after.secondInstallmentDueDate).toBeNull();
    expect(service.update(adminToken, after.id, { expectedUpdatedAt: after.updatedAt, name: after.name })).toEqual(after);
    expect(db.prepare('SELECT count(*) AS n FROM audit_events').get()?.n).toBe(2);
  });
  it('rejeita campo protegido ou PATCH vazio', () => {
    const before = created();
    for (const fields of [{}, { status: 'published' }, { timezone: 'UTC' }, { id: 'another' }]) {
      expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, ...fields })).toThrow();
    }
  });
  it.each(['reservation', 'hold', 'nominally-expired-hold'])('bloqueia comerciais com %s, mas permite apresentação', (kind) => {
    const before = created();
    if (kind === 'reservation') {
      db.prepare("INSERT INTO reservations (id, user_id, excursion_id, payment_mode, amount_cents) VALUES ('r', 'passenger', ?, 'full', 10001)").run(before.id);
    } else {
      const now = Date.now();
      db.prepare("INSERT INTO seat_holds (id, excursion_id, created_at, expires_at) VALUES ('h', ?, ?, ?)")
        .run(before.id, now - 20000, kind === 'hold' ? now + 20000 : now - 10000);
    }
    expect(service.get(adminToken, before.id).commercialEditable).toBe(false);
    for (const change of [{ capacity: 31 }, { fullPriceCents: 20000 }, { startDate: '2030-06-14' }, { boardingPoint: 'Outro' }, { eventLocation: 'Outro' }, { secondInstallmentDueDate: '2030-06-13' }]) {
      expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, ...change })).toThrow('bloqueada');
    }
    expect(service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, name: 'Nome atualizado' }).name).toBe('Nome atualizado');
  });
  it.each(['closed', 'completed', 'cancelled'])('não reagenda nem reativa estado existente %s', (status) => {
    const before = created(); db.prepare('UPDATE excursions SET status = ? WHERE id = ?').run(status, before.id);
    const current = service.get(adminToken, before.id);
    expect(current.commercialEditable).toBe(false);
    expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: current.updatedAt, endDate: '2030-06-20' })).toThrow('bloqueada');
    expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: current.updatedAt, status: 'draft' })).toThrow();
  });
  it.each([undefined, passengerToken, 'invalid'])('exige autorização também no serviço (%s)', (token) => {
    const before = created();
    expect(() => service.list(token)).toThrow(); expect(() => service.get(token, before.id)).toThrow();
    expect(() => service.create(token, tripInput)).toThrow();
    expect(() => service.update(token, before.id, { expectedUpdatedAt: before.updatedAt, name: 'Não salvar' })).toThrow();
    expect(service.get(adminToken, before.id).name).toBe(tripInput.name);
  });
  it('rejeita registro inexistente sem criar outro e resiste a ID SQL', () => {
    created();
    for (const id of ['missing', "' OR 1=1 --"]) {
      expect(() => service.get(adminToken, id)).toThrow('não encontrada');
      expect(() => service.update(adminToken, id, { name: 'Não criar' })).toThrow('não encontrada');
    }
    expect(service.list(adminToken)).toHaveLength(1);
  });
  it('reverte criação/edição se auditoria falha e preserva histórico anterior', () => {
    const before = created();
    db.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;");
    expect(() => created()).toThrow('simulated failure');
    expect(() => service.update(adminToken, before.id, { expectedUpdatedAt: before.updatedAt, name: 'Não persistir' })).toThrow('simulated failure');
    expect(service.get(adminToken, before.id)).toEqual(before);
    expect(db.prepare('SELECT count(*) AS n FROM audit_events').get()?.n).toBe(1);
    expect(service.list(adminToken)).toHaveLength(1);
  });
  it('migra banco anterior sem inventar campos e persiste edição após reabertura', () => {
    const directory = mkdtempSync(join(tmpdir(), 'agt005-'));
    const path = join(directory, 'test.sqlite');
    const oldMigrations = join(directory, '001_initial.sql');
    copyFileSync(new URL('../server/db/migrations/001_initial.sql', import.meta.url), oldMigrations);
    copyFileSync(new URL('../server/db/migrations/002_auth.sql', import.meta.url), join(directory, '002_auth.sql'));
    const first = openDatabase(path);
    let id: string;
    try {
      migrate(first, directory);
      first.prepare("INSERT INTO excursions (id, name, description, starts_at, ends_at, capacity, full_price_cents, presentation_json, administrative_notes) VALUES ('legacy', 'Anterior', '', 1800000000000, 1800000000001, 1, 0, '{\"keep\":true}', 'Preservar')").run();
      expect(migrate(first)).toBe(1);
      const fixture = excursionFixture(first);
      const legacy = fixture.service.get(adminToken, 'legacy');
      expect(legacy).toMatchObject({ imageUrl: null, eventLocation: null, departureLocal: null, timezone: null, startDate: null });
      fixture.service.update(adminToken, 'legacy', { expectedUpdatedAt: legacy.updatedAt, name: 'Nome editado' });
      expect(first.prepare("SELECT starts_at, presentation_json, administrative_notes FROM excursions WHERE id = 'legacy'").get()).toMatchObject({ starts_at: 1800000000000, presentation_json: '{"keep":true}', administrative_notes: 'Preservar' });
      const result = fixture.service.create(adminToken, tripInput); id = result.id;
      fixture.service.update(adminToken, id, { expectedUpdatedAt: result.updatedAt, capacity: 42 });
    } finally { first.close(); }
    const second = openDatabase(path);
    try {
      expect(migrate(second)).toBe(0);
      const stored = new ExcursionService(second, new AuthService(second)).get(adminToken, id);
      expect(stored).toMatchObject({ ...tripInput, capacity: 42 });
      expect(second.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    } finally { second.close(); rmSync(directory, { recursive: true, force: true }); }
  });
});
