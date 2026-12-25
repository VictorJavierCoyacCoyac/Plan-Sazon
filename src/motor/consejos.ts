import type { Receta } from '../compartido/esquemas.ts';

/** Máximo uno por paso; si hay varios, gana "evitar". */
export function consejoDelPaso(receta: Receta, pasoId: string) {
  const consejos = receta.consejos.filter((c) => c.paso === pasoId);
  return consejos.find((c) => c.tipo === 'evitar') ?? consejos[0];
}

/** La guía oficial pide yema firme o 71 °C; estas recetas no lo garantizan. */
export function llevaYemaSuave(receta: Receta): boolean {
  const temperaturas = receta.bloques.flatMap((b) => b.pasos.map((p) => p.temp_c ?? 0));
  return receta.ingredientes.some((i) => i.id === 'huevo') && Math.max(...temperaturas) < 71;
}
