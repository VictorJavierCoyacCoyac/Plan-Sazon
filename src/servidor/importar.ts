import { existsSync, readFileSync } from 'node:fs';
import { notInArray } from 'drizzle-orm';
import { type Datos, esquemaPerfil } from '../compartido/esquemas.ts';
import type { Base } from './db/abrir.ts';
import { ajustes, equipos, ingredientes, recetas, utensilios } from './db/esquema.ts';

/**
 * Pasa datos/ a la base en una sola transacción. Se puede repetir sin riesgo.
 * Ingredientes y recetas: manda Git. Equipo, utensilios y ajustes: manda la app.
 */
export function importarDatos({ db }: Base, datos: Datos) {
  return db.transaction((tx) => {
    for (const { por_100g, ...i } of datos.ingredientes) {
      const fila = {
        id: i.id,
        nombre: i.nombre,
        categoria: i.categoria,
        cuentaComoVerdura: i.cuenta_como_verdura,
        alergenos: i.alergenos,
        tempSeguraC: i.temp_segura_c,
        ...por_100g,
        piezaG: i.pieza_g,
        control: i.control,
        fuente: i.fuente,
        fdcId: i.fdc_id,
        verificado: i.verificado,
        acido: i.acido,
      };
      tx.insert(ingredientes)
        .values(fila)
        .onConflictDoUpdate({ target: ingredientes.id, set: fila })
        .run();
    }
    for (const r of datos.recetas) {
      const fila = {
        id: r.id,
        nombre: r.nombre,
        rol: r.rol,
        tecnica: r.tecnica,
        proteina: r.proteina,
        obviedad: r.obviedad,
        retirada: false,
        datos: r,
      };
      tx.insert(recetas).values(fila).onConflictDoUpdate({ target: recetas.id, set: fila }).run();
    }
    const vigentes = datos.recetas.map((r) => r.id);
    tx.update(recetas).set({ retirada: true }).where(notInArray(recetas.id, vigentes)).run();

    for (const e of datos.equipos.equipos)
      tx.insert(equipos).values({ id: e.id, datos: e }).onConflictDoNothing().run();
    for (const u of datos.equipos.utensilios)
      tx.insert(utensilios).values(u).onConflictDoNothing().run();
    tx.insert(ajustes)
      .values({
        clave: 'presupuesto_watts',
        valor: datos.equipos.presupuesto_watts_simultaneo,
      })
      .onConflictDoNothing()
      .run();
    return { ingredientes: datos.ingredientes.length, recetas: datos.recetas.length };
  });
}

/** Guarda el perfil solo si aún no hay uno. No imprime su contenido: son datos de salud. */
export function importarPerfil({ db }: Base, ruta: string): boolean {
  if (!existsSync(ruta)) return false;
  const perfil = esquemaPerfil.parse(JSON.parse(readFileSync(ruta, 'utf8')));
  const { changes } = db
    .insert(ajustes)
    .values({ clave: 'perfil', valor: perfil })
    .onConflictDoNothing()
    .run();
  return changes > 0;
}

export function importarTodo(base: Base, datos: Datos, rutaPerfil: string): string {
  const n = importarDatos(base, datos);
  const perfil = importarPerfil(base, rutaPerfil) ? ' y tu perfil' : '';
  return `Importados ${n.ingredientes} ingredientes, ${n.recetas} recetas${perfil}`;
}
