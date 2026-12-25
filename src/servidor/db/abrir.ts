import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as esquema from './esquema.ts';

const MIGRACIONES = fileURLToPath(new URL('./migraciones', import.meta.url));

/** Abre la base, crea la carpeta si falta y aplica las migraciones pendientes. */
export function abrirBase(ruta: string) {
  mkdirSync(dirname(ruta), { recursive: true });
  const sqlite = new Database(ruta);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema: esquema });
  migrate(db, { migrationsFolder: MIGRACIONES });
  return { sqlite, db };
}

export type Base = ReturnType<typeof abrirBase>;
