import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Ingrediente, Recetario } from '../../compartido/esquemas.ts';
import type { Base } from '../db/abrir.ts';
import { ajustes, historial, ingredientes, recetas, utensilios } from '../db/esquema.ts';

export function rutaRecetario({ db }: Base) {
  return new Hono().get('/', (c) => {
    const watts = db.select().from(ajustes).where(eq(ajustes.clave, 'presupuesto_watts')).get();
    const recetario: Recetario = {
      recetas: db
        .select({ datos: recetas.datos })
        .from(recetas)
        .where(eq(recetas.retirada, false))
        .orderBy(recetas.nombre)
        .all()
        .map((r) => r.datos),
      ingredientes: db
        .select()
        .from(ingredientes)
        .all()
        .map(
          (i): Ingrediente => ({
            id: i.id,
            nombre: i.nombre,
            categoria: i.categoria,
            cuenta_como_verdura: i.cuentaComoVerdura,
            alergenos: i.alergenos,
            temp_segura_c: i.tempSeguraC,
            por_100g: {
              kcal: i.kcal,
              proteina: i.proteina,
              carbos: i.carbos,
              grasa: i.grasa,
              fibra: i.fibra,
            },
            pieza_g: i.piezaG,
            control: i.control,
            fuente: i.fuente,
            fdc_id: i.fdcId,
            verificado: i.verificado,
            acido: i.acido,
          }),
        ),
      utensilios: db.select().from(utensilios).all(),
      presupuestoWatts: Number(watts?.valor ?? 1440),
      probadas: db
        .selectDistinct({ id: historial.recetaId })
        .from(historial)
        .all()
        .map((h) => h.id),
    };
    return c.json(recetario);
  });
}
