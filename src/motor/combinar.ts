import type { Receta } from '../compartido/esquemas.ts';

/** Reglas 1 y 2 de docs/PLAN.md 4.3: combina el sabor y no se repite el dominante. */
export function combinaSabor(fuerte: Receta, complemento: Receta): boolean {
  const dominante = complemento.sabor[0];
  return (
    complemento.sabor.some((s) => fuerte.combina_sabor.includes(s)) &&
    (dominante === 'neutro' || dominante !== fuerte.sabor[0])
  );
}
