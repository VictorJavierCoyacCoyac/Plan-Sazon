import type { Ingrediente, Nutrientes, Receta } from '../compartido/esquemas.ts';

const CLAVES = ['kcal', 'proteina', 'carbos', 'grasa', 'fibra'] as const;

export interface NutricionReceta {
  total: Nutrientes;
  porPorcion: Nutrientes;
  /** false si algún ingrediente sigue con valores estimados. */
  verificado: boolean;
}

/** Suma todos los ingredientes, opcionales incluidos. Sin redondear: eso es de la interfaz. */
export function nutricionReceta(
  receta: Receta,
  ingredientes: ReadonlyMap<string, Ingrediente>,
): NutricionReceta {
  const total: Nutrientes = { kcal: 0, proteina: 0, carbos: 0, grasa: 0, fibra: 0 };
  let verificado = true;
  for (const { id, g } of receta.ingredientes) {
    const ingrediente = ingredientes.get(id);
    if (!ingrediente) throw new Error(`${receta.id}: no existe el ingrediente "${id}"`);
    for (const k of CLAVES) total[k] += (ingrediente.por_100g[k] * g) / 100;
    if (!ingrediente.verificado && ingrediente.control !== 'infinito') verificado = false;
  }
  const porPorcion = { ...total };
  for (const k of CLAVES) porPorcion[k] /= receta.porciones;
  return { total, porPorcion, verificado };
}
