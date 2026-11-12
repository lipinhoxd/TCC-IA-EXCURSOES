import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { AuthService } from '../auth/service.ts';
import { AuthError } from '../auth/errors.ts';
import { objectInput } from '../auth/validation.ts';
import { transaction } from '../db/connection.ts';
import { descriptiveFields, fieldNames, localTime, normalizeFields, TIMEZONE, validateComplete } from './validation.ts';
import type { AdminExcursion, ExcursionFields, ExcursionSummary } from '../../src/excursions/types.ts';

export class ExcursionService {
  private readonly db: DatabaseSync;
  private readonly auth: AuthService;
  constructor(db: DatabaseSync, auth: AuthService) { this.db = db; this.auth = auth; }

  private read(id: string): AdminExcursion {
    const row = this.db.prepare('SELECT * FROM excursions WHERE id = ?').get(id);
    if (!row) throw new AuthError(404, 'Excursão não encontrada.');
    // Não presumir que uma retenção nominalmente vencida já foi reconciliada.
    const linked = this.db.prepare(`SELECT 1 FROM reservations WHERE excursion_id = ?
      UNION ALL SELECT 1 FROM seat_holds WHERE excursion_id = ? AND status = 'active' LIMIT 1`).get(id, id);
    return {
      id: String(row.id), name: String(row.name), description: String(row.description),
      imageUrl: row.image_url as string | null, eventLocation: row.event_location as string | null,
      boardingPoint: row.boarding_point as string | null, startDate: row.start_date as string | null,
      endDate: row.end_date as string | null,
      departureLocal: row.departure_at === null ? null : localTime(Number(row.departure_at)).slice(0, 16),
      capacity: Number(row.capacity), fullPriceCents: Number(row.full_price_cents),
      allowsInstallments: row.allows_installments === 1,
      secondInstallmentDueDate: row.second_installment_due_at === null ? null : localTime(Number(row.second_installment_due_at)).slice(0, 10),
      timezone: row.timezone as string | null, status: String(row.status), updatedAt: Number(row.updated_at),
      commercialEditable: !linked && ['draft', 'published'].includes(String(row.status)) && (row.timezone === null || row.timezone === TIMEZONE),
    };
  }

  list(token: unknown): ExcursionSummary[] {
    this.auth.requireAdmin(token);
    return this.db.prepare('SELECT id, name, status FROM excursions ORDER BY created_at DESC, id').all() as unknown as ExcursionSummary[];
  }
  get(token: unknown, id: string): AdminExcursion {
    this.auth.requireAdmin(token); return this.read(id);
  }
  private audit(actor: string, before: AdminExcursion | null, after: AdminExcursion): void {
    this.db.prepare(`INSERT INTO audit_events (id, actor_user_id, entity_type, entity_id, operation, previous_state, next_state, details_json)
      VALUES (?, ?, 'excursion', ?, ?, ?, ?, ?)`)
      .run(randomUUID(), actor, after.id, before ? 'excursion.updated' : 'excursion.created', before?.status ?? null, after.status,
        JSON.stringify({ before, after, timezone: TIMEZONE }));
  }
  create(token: unknown, value: unknown): AdminExcursion {
    return transaction(this.db, () => {
      const actor = this.auth.requireAdmin(token);
      const input = normalizeFields(value) as ExcursionFields;
      const times = validateComplete(input);
      const id = randomUUID();
      this.db.prepare(`INSERT INTO excursions (id, name, description, image_url, event_location, boarding_point,
        start_date, end_date, starts_at, ends_at, departure_at, timezone, capacity, full_price_cents,
        allows_installments, second_installment_due_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`)
        .run(id, input.name, input.description, input.imageUrl, input.eventLocation, input.boardingPoint,
          input.startDate, input.endDate, times.start, times.end, times.departure, TIMEZONE, input.capacity,
          input.fullPriceCents, Number(input.allowsInstallments), times.due);
      const after = this.read(id); this.audit(actor.id, null, after); return after;
    });
  }
  update(token: unknown, id: string, value: unknown): AdminExcursion {
    return transaction(this.db, () => {
      const actor = this.auth.requireAdmin(token);
      const before = this.read(id);
      const raw = objectInput(value, [...fieldNames, 'expectedUpdatedAt']);
      if (raw.expectedUpdatedAt !== before.updatedAt) throw new AuthError(409, 'A excursão mudou. Reabra a edição antes de salvar.');
      const fields = Object.fromEntries(Object.entries(raw).filter(([key]) => key !== 'expectedUpdatedAt'));
      if (Object.keys(fields).length === 0) throw new AuthError(400, 'Informe um campo para atualizar.');
      const changes = normalizeFields(fields);
      const changed = Object.keys(changes).filter((key) => changes[key as keyof ExcursionFields] !== before[key as keyof ExcursionFields]);
      if (changed.length === 0) return before;
      const commercial = changed.some((key) => !descriptiveFields.includes(key));
      if (commercial && !before.commercialEditable) throw new AuthError(409, 'Edição comercial/temporal bloqueada pelo estado da excursão ou por reserva/retenção vinculada.');
      const input = { ...before, ...changes };
      if (commercial) {
        const complete = Object.fromEntries(fieldNames.map((key) => [key, input[key as keyof ExcursionFields]])) as unknown as ExcursionFields;
        const times = validateComplete(complete);
        this.db.prepare(`UPDATE excursions SET event_location = ?, boarding_point = ?, start_date = ?, end_date = ?,
          starts_at = ?, ends_at = ?, departure_at = ?, timezone = ?, capacity = ?, full_price_cents = ?,
          allows_installments = ?, second_installment_due_at = ? WHERE id = ?`)
          .run(input.eventLocation, input.boardingPoint, input.startDate, input.endDate, times.start, times.end,
            times.departure, TIMEZONE, input.capacity, input.fullPriceCents, Number(input.allowsInstallments), times.due, id);
      }
      this.db.prepare('UPDATE excursions SET name = ?, description = ?, image_url = ? WHERE id = ?')
        .run(input.name, input.description, input.imageUrl, id);
      const after = this.read(id); this.audit(actor.id, before, after); return after;
    });
  }
}
