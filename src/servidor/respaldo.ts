import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type Database from 'better-sqlite3';

const COPIAS = 14;
const PATRON = /^sazon-\d{4}-\d{2}-\d{2}\.db$/;

/** Fecha local AAAA-MM-DD, según TZ. */
export function fechaLocal(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Crea el respaldo de esa fecha si no existe y conserva los 14 más recientes. */
export function respaldar(sqlite: Database.Database, carpeta: string, fecha: string) {
  mkdirSync(carpeta, { recursive: true });
  const destino = join(carpeta, `sazon-${fecha}.db`);
  const creado = !existsSync(destino);
  if (creado) {
    // Se escribe aparte para que un corte a la mitad no deje un respaldo que parezca bueno.
    const temporal = `${destino}.parcial`;
    rmSync(temporal, { force: true });
    sqlite.prepare('VACUUM INTO ?').run(temporal);
    renameSync(temporal, destino);
  }
  const copias = readdirSync(carpeta)
    .filter((n) => PATRON.test(n))
    .sort();
  for (const vieja of copias.slice(0, -COPIAS)) rmSync(join(carpeta, vieja));
  return { destino, creado };
}
