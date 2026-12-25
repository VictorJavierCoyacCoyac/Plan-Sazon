import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { nutrientesUsda } from '../scripts/usda.ts';
import { cargarDatos } from '../src/servidor/datos.ts';
import { abrirBase, type Base } from '../src/servidor/db/abrir.ts';
import { ajustes, recetas, utensilios } from '../src/servidor/db/esquema.ts';
import { importarDatos, importarPerfil } from '../src/servidor/importar.ts';

const { datos } = cargarDatos();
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

test('importar dos veces no duplica ni pisa lo que editaste', () => {
  importarDatos(base, datos);
  base.db.update(utensilios).set({ tengo: true }).where(eq(utensilios.id, 'termometro')).run();
  importarDatos(base, datos);
  expect(base.db.select().from(recetas).all()).toHaveLength(datos.recetas.length);
  const termometro = base.db.select().from(utensilios).where(eq(utensilios.id, 'termometro')).get();
  expect(termometro?.tengo).toBe(true);
});

test('una receta que sale de Git se retira, y vuelve si regresa', () => {
  importarDatos(base, datos);
  importarDatos(base, { ...datos, recetas: datos.recetas.slice(1) });
  const retiradas = () => base.db.select().from(recetas).where(eq(recetas.retirada, true)).all();
  expect(retiradas().map((r) => r.id)).toEqual([datos.recetas[0]?.id]);
  importarDatos(base, datos);
  expect(retiradas()).toEqual([]);
});

test('el perfil se importa una sola vez', () => {
  const ruta = join(carpeta, 'perfil.json');
  expect(importarPerfil(base, ruta)).toBe(false);
  const perfil = (inicio: number) =>
    JSON.stringify({
      meta: { peso_kg: 70 },
      kcal: { inicio, reparto: { desayuno: 1, comida: 1, cena: 1, colacion: 1 } },
      proteina_g: [100, 110],
      alergias: [],
      exclusiones_generales: [],
    });
  writeFileSync(ruta, perfil(2000));
  expect(importarPerfil(base, ruta)).toBe(true);
  writeFileSync(ruta, perfil(9999));
  expect(importarPerfil(base, ruta)).toBe(false);
  const fila = base.db.select().from(ajustes).where(eq(ajustes.clave, 'perfil')).get();
  expect(fila?.valor).toMatchObject({ kcal: { inicio: 2000 } });
});

test('USDA: entiende búsqueda y detalle, y no inventa lo que falta', () => {
  const comunes = { fdcId: 1, description: 'x', dataType: 'Foundation' };
  const busqueda = [
    ['958', 143.4],
    ['203', 12.56],
    ['205', 0.72],
    ['204', 9.51],
  ].map(([n, value]) => ({ nutrientNumber: String(n), value: Number(value) }));
  const esperado = { kcal: 143, proteina: 12.6, carbos: 0.7, grasa: 9.5, fibra: 0 };
  expect(nutrientesUsda({ ...comunes, foodNutrients: busqueda })).toEqual(esperado);
  const detalle = busqueda.map((n) => ({
    nutrient: { number: n.nutrientNumber },
    amount: n.value,
  }));
  expect(nutrientesUsda({ ...comunes, foodNutrients: detalle })).toEqual(esperado);
  expect(nutrientesUsda({ ...comunes, foodNutrients: busqueda.slice(1) })).toBeNull();
});
