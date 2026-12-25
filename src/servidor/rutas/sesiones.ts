import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { esquemaCalificacion, esquemaSesion, type Sesion } from '../../compartido/esquemas.ts';
import { proyectar } from '../../motor/sesion.ts';
import { type Avisador, guardarSesion } from '../avisador.ts';
import { cuerpo } from '../cuerpo.ts';
import type { Base } from '../db/abrir.ts';
import { historial, sesiones } from '../db/esquema.ts';
import { fechaLocal } from '../respaldo.ts';

/** Minutos que tomó cada paso de un plato, según lo que alargaste o adelantaste. */
export function minutosReales(sesion: Sesion, plato: number): Record<string, number[]> {
  const minutos: Record<string, number[]> = {};
  for (const b of proyectar(sesion, sesion.servidaEl ?? sesion.creada).bloques) {
    if (b.plato !== plato || sesion.bloques[b.indice]?.inicio == null) continue;
    for (const p of b.pasos) {
      const lista = minutos[p.id] ?? [];
      lista.push(Math.round(((p.fin - p.inicio) / 60_000) * 10) / 10);
      minutos[p.id] = lista;
    }
  }
  return minutos;
}

export function rutaSesiones(base: Base, avisador: Avisador) {
  const { db } = base;
  return new Hono()
    .put('/', async (c) => {
      const recibida = await cuerpo(c, esquemaSesion);
      const ahora = Date.now();
      try {
        proyectar(recibida, ahora);
      } catch {
        throw new HTTPException(400, { message: 'La sesión no se puede acomodar' });
      }
      const vigente = guardarSesion(base, recibida);
      avisador.seguir(vigente, ahora);
      return c.json({ revision: vigente.revision });
    })
    .post('/vista', async (c) => {
      const { visible } = await cuerpo(c, z.strictObject({ visible: z.boolean() }));
      avisador.vista(visible, Date.now());
      return c.json({ ok: true });
    })
    .post('/cancelar', async (c) => {
      const { id } = await cuerpo(c, z.strictObject({ id: z.uuid() }));
      avisador.olvidar(id);
      db.delete(sesiones).where(eq(sesiones.id, id)).run();
      return c.json({ ok: true });
    })
    .post('/calificar', async (c) => {
      const { sesionId, calificacion, nota } = await cuerpo(c, esquemaCalificacion);
      const sesion = db.select().from(sesiones).where(eq(sesiones.id, sesionId)).get()?.datos;
      if (!sesion?.servidaEl) throw new HTTPException(404, { message: 'No encuentro esa comida' });
      const fecha = fechaLocal(new Date(sesion.servidaEl));
      db.transaction((tx) => {
        sesion.platos.forEach(({ receta, porciones }, i) => {
          tx.insert(historial)
            .values({
              sesionId,
              recetaId: receta.id,
              fecha,
              porciones,
              calificacion,
              nota,
              minutosReales: minutosReales(sesion, i),
            })
            .onConflictDoUpdate({
              target: [historial.sesionId, historial.recetaId],
              set: { calificacion, nota },
            })
            .run();
        });
      });
      return c.json({ ok: true });
    });
}
