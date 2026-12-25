import type { Nutrientes } from '../src/compartido/esquemas.ts';

export interface AlimentoUsda {
  fdcId: number;
  description: string;
  dataType: string;
  foodNutrients: {
    // búsqueda
    nutrientNumber?: string;
    value?: number;
    // detalle
    nutrient?: { number: string };
    amount?: number;
  }[];
}

/** Números de nutriente de FoodData Central, en orden de preferencia. */
const NUMEROS: Record<keyof Nutrientes, string[]> = {
  kcal: ['208', '958', '957'],
  proteina: ['203'],
  carbos: ['205'],
  grasa: ['204', '298'],
  fibra: ['291'],
};

/** Valores por 100 g. null si falta algo indispensable; la fibra ausente cuenta como 0. */
export function nutrientesUsda(alimento: AlimentoUsda): Nutrientes | null {
  const valores = new Map(
    alimento.foodNutrients.map((n) => [
      n.nutrientNumber ?? n.nutrient?.number,
      n.value ?? n.amount,
    ]),
  );
  const buscar = (k: keyof Nutrientes) =>
    NUMEROS[k].map((n) => valores.get(n)).find((v) => v !== undefined);
  const [kcal, proteina, carbos, grasa] = [
    buscar('kcal'),
    buscar('proteina'),
    buscar('carbos'),
    buscar('grasa'),
  ];
  if (kcal === undefined || proteina === undefined || carbos === undefined || grasa === undefined)
    return null;
  const r = (v: number) => Math.max(0, Math.round(v * 10) / 10);
  return {
    kcal: Math.round(kcal),
    proteina: r(proteina),
    carbos: r(carbos),
    grasa: r(grasa),
    fibra: r(buscar('fibra') ?? 0),
  };
}
