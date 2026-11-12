import { openDatabase } from './db/connection.ts';
import { migrate } from './db/migrate.ts';
import { AuthService } from './auth/service.ts';
import { httpConfig } from './http/config.ts';
import { createAuthServer } from './http/app.ts';
import { ExcursionService } from './excursions/service.ts';

const config = httpConfig(process.env);
const db = openDatabase(process.env.DATABASE_PATH ?? './data/excursoes.sqlite');
try { migrate(db); } catch (error) { db.close(); throw error; }
const auth = new AuthService(db);
const server = createAuthServer(auth, config, new ExcursionService(db, auth));
server.on('error', () => {
  console.error('Não foi possível iniciar a API local. Verifique a porta 3001.');
  db.close();
  process.exitCode = 1;
});
server.listen(3001, '127.0.0.1', () => console.info('API de acesso disponível em http://127.0.0.1:3001.'));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => db.close()));
}
