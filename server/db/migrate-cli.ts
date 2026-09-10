import { openDatabase } from './connection.ts';
import { migrate } from './migrate.ts';

const db = openDatabase(process.env.DATABASE_PATH ?? './data/excursoes.sqlite');
try {
  const count = migrate(db);
  console.info(`Migrations aplicadas: ${count}. Banco atualizado.`);
} finally {
  db.close();
}
