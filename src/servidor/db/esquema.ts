import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { Equipos, Ingrediente, Receta, Sesion } from '../../compartido/esquemas.ts';

// Cada fase agrega las tablas que usa. Lista completa en docs/PLAN.md, sección 3.

/** Perfil, metas, presupuesto de watts y demás ajustes. */
export const ajustes = sqliteTable('ajustes', {
  clave: text().primaryKey(),
  valor: text({ mode: 'json' }).notNull(),
  actualizadoEl: text('actualizado_el').notNull().default(sql`(datetime('now'))`),
});

export const ingredientes = sqliteTable('ingredientes', {
  id: text().primaryKey(),
  nombre: text().notNull(),
  categoria: text().$type<Ingrediente['categoria']>().notNull(),
  cuentaComoVerdura: integer('cuenta_como_verdura', { mode: 'boolean' }).notNull(),
  alergenos: text({ mode: 'json' }).$type<string[]>().notNull(),
  tempSeguraC: real('temp_segura_c'),
  kcal: real().notNull(),
  proteina: real().notNull(),
  carbos: real().notNull(),
  grasa: real().notNull(),
  fibra: real().notNull(),
  piezaG: real('pieza_g'),
  control: text().$type<Ingrediente['control']>().notNull(),
  fuente: text().$type<Ingrediente['fuente']>().notNull(),
  fdcId: integer('fdc_id'),
  verificado: integer({ mode: 'boolean' }).notNull(),
  acido: integer({ mode: 'boolean' }).notNull(),
});

/** Se importan una vez; después manda lo que edites en la app. */
export const equipos = sqliteTable('equipos', {
  id: text().$type<Equipos['equipos'][number]['id']>().primaryKey(),
  datos: text({ mode: 'json' }).$type<Equipos['equipos'][number]>().notNull(),
});

export const utensilios = sqliteTable('utensilios', {
  id: text().primaryKey(),
  nombre: text().notNull(),
  /** null = la app todavía no ha preguntado. */
  tengo: integer({ mode: 'boolean' }),
});

export const recetas = sqliteTable(
  'recetas',
  {
    id: text().primaryKey(),
    nombre: text().notNull(),
    rol: text().$type<Receta['rol']>().notNull(),
    tecnica: text().notNull(),
    proteina: text().$type<Receta['proteina']>(),
    obviedad: integer().notNull(),
    /** Ya no está en datos/recetas. Se conserva por el historial. */
    retirada: integer({ mode: 'boolean' }).notNull().default(false),
    datos: text({ mode: 'json' }).$type<Receta>().notNull(),
  },
  (t) => [index('recetas_rol').on(t.rol)],
);

/** Una comida en curso o terminada. */
export const sesiones = sqliteTable('sesion_cocina', {
  id: text().primaryKey(),
  revision: integer().notNull(),
  creada: integer().notNull(),
  servidaEl: integer('servida_el'),
  datos: text({ mode: 'json' }).$type<Sesion>().notNull(),
});

export const historial = sqliteTable(
  'historial_recetas',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    sesionId: text('sesion_id')
      .notNull()
      .references(() => sesiones.id),
    recetaId: text('receta_id').notNull(),
    fecha: text().notNull(),
    porciones: integer().notNull(),
    calificacion: integer().notNull(),
    nota: text().notNull(),
    /** Minutos que tomó cada paso, por id. En tandas, uno por vuelta. */
    minutosReales: text('minutos_reales', { mode: 'json' })
      .$type<Record<string, number[]>>()
      .notNull(),
  },
  (t) => [
    uniqueIndex('historial_sesion_receta').on(t.sesionId, t.recetaId),
    index('historial_receta').on(t.recetaId),
  ],
);

/** Teléfonos que aceptaron recibir avisos. */
export const suscripciones = sqliteTable('suscripciones_push', {
  endpoint: text().primaryKey(),
  p256dh: text().notNull(),
  auth: text().notNull(),
});
