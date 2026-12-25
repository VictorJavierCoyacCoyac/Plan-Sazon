import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { crearApp } from '../src/servidor/app.ts';
import { Avisador } from '../src/servidor/avisador.ts';
import { abrirBase, type Base } from '../src/servidor/db/abrir.ts';
import { ajustes } from '../src/servidor/db/esquema.ts';
import { respaldar } from '../src/servidor/respaldo.ts';

const enviar = async () => 0;
const app = () => crearApp(base, new Avisador(enviar), enviar);

let carpeta: string;
let base: Base;

beforeEach(() => {
  carpeta = mkdtempSync(join(tmpdir(), 'sazon-'));
  base = abrirBase(join(carpeta, 'sazon.db'));
});
afterEach(() => {
  base.sqlite.close();
  rmSync(carpeta, { recursive: true, force: true });
});

test('salud responde y una ruta de API desconocida da 404 en JSON', async () => {
  const salud = await app().request('/api/salud');
  expect(salud.status).toBe(200);
  expect(await salud.json()).toEqual({ ok: true });
  expect((await app().request('/api/nada')).status).toBe(404);
});

test('salud da 503 si la base no responde', async () => {
  base.sqlite.exec('DROP TABLE ajustes');
  expect((await app().request('/api/salud')).status).toBe(503);
});

test('el respaldo se puede abrir y trae los datos', () => {
  base.db
    .insert(ajustes)
    .values({ clave: 'prueba', valor: { a: 1 } })
    .run();
  const { destino } = respaldar(base.sqlite, join(carpeta, 'respaldos'), '2026-12-25');
  const copia = new Database(destino, { readonly: true });
  expect(copia.prepare('SELECT clave FROM ajustes').all()).toEqual([{ clave: 'prueba' }]);
  copia.close();
});

test('uno por día y se conservan los 14 más recientes', () => {
  const destino = join(carpeta, 'respaldos');
  for (let dia = 1; dia <= 16; dia++) {
    respaldar(base.sqlite, destino, `2026-12-${String(dia).padStart(2, '0')}`);
  }
  expect(respaldar(base.sqlite, destino, '2026-12-16').creado).toBe(false);
  const copias = readdirSync(destino).sort();
  expect(copias).toHaveLength(14);
  expect(copias[0]).toBe('sazon-2026-12-03.db');
});
