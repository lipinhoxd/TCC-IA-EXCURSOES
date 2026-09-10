import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './connection.ts';

const migrationsDirectory = fileURLToPath(new URL('./migrations/', import.meta.url));

export function migrate(db: DatabaseSync, directory = migrationsDirectory): number {
  return transaction(db, () => {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY NOT NULL,
      checksum TEXT NOT NULL,
      applied_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
    ) STRICT`);
    const files = readdirSync(directory).filter((name) => name.endsWith('.sql')).sort();
    if (files.some((name) => !/^\d{3}_[a-z0-9_]+\.sql$/.test(name))) {
      throw new Error('Nome de migration inválido.');
    }
    const applied = db.prepare('SELECT name, checksum FROM schema_migrations ORDER BY name').all();
    for (const [index, row] of applied.entries()) {
      if (files[index] !== row.name) throw new Error('Histórico de migrations divergente.');
    }
    let count = 0;
    for (const name of files) {
      const sql = readFileSync(join(directory, name), 'utf8');
      const checksum = createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
      const previous = applied.find((row) => row.name === name);
      if (previous) {
        if (previous.checksum !== checksum) throw new Error(`Migration alterada: ${name}`);
        continue;
      }
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (name, checksum) VALUES (?, ?)').run(name, checksum);
      count++;
    }
    return count;
  });
}
