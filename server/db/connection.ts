import { mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(path: string): DatabaseSync {
  if (!path.trim()) throw new Error('DATABASE_PATH não pode ser vazio.');
  if (path !== ':memory:') {
    if (!/\.(sqlite|db)$/i.test(path)) throw new Error('Use extensão .sqlite ou .db para o banco.');
    const absolute = resolve(path);
    for (const directory of ['public', 'dist', 'src', 'TCC']) {
      const protectedPath = resolve(directory).toLowerCase();
      if (absolute.toLowerCase() === protectedPath || absolute.toLowerCase().startsWith(protectedPath + sep)) {
        throw new Error('O banco deve ficar fora de diretórios públicos, de código ou metodológicos.');
      }
    }
    mkdirSync(dirname(absolute), { recursive: true });
  }
  const db = new DatabaseSync(path, {
    enableForeignKeyConstraints: true,
    enableDoubleQuotedStringLiterals: false,
    allowExtension: false,
    timeout: 5000,
  });
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA recursive_triggers = OFF;');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// O callback deve ser estritamente síncrono; não executar I/O externo na transação.
export function transaction<T>(db: DatabaseSync, operation: () => T extends PromiseLike<unknown> ? never : T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    if (result && typeof (result as { then?: unknown }).then === 'function') {
      throw new Error('Transações exigem callback síncrono.');
    }
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
