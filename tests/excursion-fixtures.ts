import type { DatabaseSync } from 'node:sqlite';
import { AuthService, digestToken, SESSION_TTL, IDLE_TTL } from '../server/auth/service.ts';
import { ExcursionService } from '../server/excursions/service.ts';

export const adminToken = 'a'.repeat(43);
export const passengerToken = 'p'.repeat(43);
export const tripInput = {
  name: 'Excursão simulada', description: 'Descrição exclusivamente de teste.',
  imageUrl: 'https://res.cloudinary.com/simulated/image/upload/test.jpg',
  eventLocation: 'Local simulado', boardingPoint: 'Ponto simulado',
  startDate: '2030-06-15', endDate: '2030-06-16', departureLocal: '2030-06-15T06:00',
  capacity: 30, fullPriceCents: 10001, allowsInstallments: true, secondInstallmentDueDate: '2030-06-14',
};
export function excursionFixture(db: DatabaseSync) {
  const now = Date.now();
  for (const [id, role, token, cpf] of [['admin', 'admin', adminToken, '00000000191'], ['passenger', 'passenger', passengerToken, '00000000272']]) {
    db.prepare(`INSERT INTO users (id, full_name, cpf, birth_date, phone, email, password_hash, role, status)
      VALUES (?, 'Pessoa Simulada', ?, '1990-01-01', '+5511912345678', ?, 'SIMULATED_NOT_FOR_LOGIN', ?, 'active')`)
      .run(id!, cpf!, `${id}@example.invalid`, role!);
    db.prepare('INSERT INTO auth_sessions VALUES (?, ?, ?, ?, ?)')
      .run(digestToken(token!), id!, now, now + SESSION_TTL, now + IDLE_TTL);
  }
  const auth = new AuthService(db);
  return { auth, service: new ExcursionService(db, auth) };
}
