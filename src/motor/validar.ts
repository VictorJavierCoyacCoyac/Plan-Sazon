import type { Datos, Ingrediente, Receta } from '../compartido/esquemas.ts';
import { planificar } from './planificar.ts';

export interface Hallazgos {
  errores: string[];
  avisos: string[];
}

const WATTS_MAX_RECETA = 900;

function repetidos(ids: string[]): string[] {
  return [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
}

/** Revisa lo que un esquema no ve: referencias, capacidad, seguridad y tiempos. */
export function validarDatos(datos: Datos): Hallazgos {
  const errores: string[] = [];
  const avisos: string[] = [];
  const ingredientes = new Map(datos.ingredientes.map((i) => [i.id, i]));

  for (const x of repetidos(datos.ingredientes.map((i) => i.id)))
    errores.push(`ingredientes: "${x}" repetido`);
  for (const x of repetidos(datos.recetas.map((r) => r.id)))
    errores.push(`recetas: "${x}" repetida`);

  const conocidos = new Set([...ingredientes.keys(), ...datos.reglas.sin_capturar]);
  const enReglas = [
    ...datos.reglas.sustituciones.flatMap((s) => [s.de, s.a]),
    ...datos.reglas.afinidades.flatMap((a) => a.con),
  ];
  for (const x of new Set(enReglas))
    if (!conocidos.has(x)) errores.push(`reglas: no existe el ingrediente "${x}"`);

  for (const receta of datos.recetas) {
    const h = validarReceta(receta, ingredientes, datos.equipos);
    errores.push(...h.errores.map((e) => `${receta.id}: ${e}`));
    avisos.push(...h.avisos.map((a) => `${receta.id}: ${a}`));
  }
  return { errores, avisos };
}

export function validarReceta(
  receta: Receta,
  ingredientes: ReadonlyMap<string, Ingrediente>,
  config: Datos['equipos'],
): Hallazgos {
  const errores: string[] = [];
  const avisos: string[] = [];
  const [sarten, parrilla, arrocera] = config.equipos;
  const pasos = new Map(
    receta.bloques.flatMap((bloque) => bloque.pasos.map((paso) => [paso.id, { bloque, paso }])),
  );
  const usados = new Set(receta.ingredientes.map((i) => i.id));

  // Referencias
  for (const x of repetidos(receta.bloques.flatMap((b) => b.pasos.map((p) => p.id))))
    errores.push(`paso "${x}" repetido`);
  for (const x of repetidos(receta.bloques.map((b) => b.id)))
    errores.push(`bloque "${x}" repetido`);
  for (const i of receta.ingredientes) {
    if (!ingredientes.has(i.id)) errores.push(`no existe el ingrediente "${i.id}"`);
    if (i.paso !== null && !pasos.has(i.paso))
      errores.push(`${i.id}: no existe el paso "${i.paso}"`);
    if (i.ajustable && (i.g < i.ajustable[0] || i.g > i.ajustable[1]))
      errores.push(`${i.id}: ${i.g} g está fuera de su rango ajustable`);
  }
  for (const c of receta.consejos)
    if (!pasos.has(c.paso)) errores.push(`consejo en un paso que no existe: "${c.paso}"`);
  for (const s of receta.guardar.separar)
    if (!usados.has(s)) errores.push(`guardar.separar: "${s}" no está en la receta`);
  for (const u of receta.requiere)
    if (!config.utensilios.some((x) => x.id === u)) errores.push(`no existe el utensilio "${u}"`);
  if (receta.porciones > receta.porciones_max) errores.push('porciones supera porciones_max');

  // Bloques
  const wattsArrocera = [0, arrocera.watts_warm, arrocera.watts_cook];
  for (const b of receta.bloques) {
    for (const d of b.depende_de)
      if (!receta.bloques.some((x) => x.id === d))
        errores.push(`${b.id}: depende de "${d}", que no existe`);
    for (const p of b.pasos) {
      const valido =
        b.recurso === 'sarten'
          ? p.watts === 0 || (parrilla.niveles_w.includes(p.watts) && p.watts <= WATTS_MAX_RECETA)
          : b.recurso === 'arrocera'
            ? wattsArrocera.includes(p.watts)
            : p.watts === 0;
      if (!valido) errores.push(`${p.id}: ${p.watts} W no es un nivel válido de ${b.recurso}`);
    }
    if (b.tanda) {
      const { repetir } = b.tanda;
      const primero = b.pasos.findIndex((p) => p.id === repetir[0]);
      const seguidos = repetir.every((x, i) => b.pasos[primero + i]?.id === x);
      if (primero < 0 || !seguidos)
        errores.push(`${b.id}: los pasos de la tanda deben ir seguidos`);
      if (b.recurso !== 'sarten') errores.push(`${b.id}: solo la sartén lleva tandas`);
    }
  }

  // Capacidad
  const gramosEn = (recurso: string, cuenta: (i: Ingrediente) => boolean) =>
    receta.ingredientes.reduce((suma, x) => {
      const i = ingredientes.get(x.id);
      const enRecurso = x.paso !== null && pasos.get(x.paso)?.bloque.recurso === recurso;
      return suma + (i && enRecurso && cuenta(i) ? x.g / receta.porciones : 0);
    }, 0);
  const tanda = receta.bloques.find((b) => b.recurso === 'sarten')?.tanda;
  const porVez = Math.min(tanda?.porciones ?? receta.porciones_max, receta.porciones_max);
  const carne = gramosEn('sarten', (i) => i.categoria === 'proteina' && i.id !== 'huevo') * porVez;
  if (carne > sarten.max_proteina_g)
    errores.push(`${carne} g de proteína no caben en la sartén (máximo ${sarten.max_proteina_g})`);
  const huevos =
    (gramosEn('sarten', (i) => i.id === 'huevo') * porVez) /
    (ingredientes.get('huevo')?.pieza_g ?? 50);
  if (huevos > sarten.max_huevos)
    errores.push(`${huevos} huevos no caben en la sartén (máximo ${sarten.max_huevos})`);
  for (const [id, maximo] of [
    ['arroz_blanco', arrocera.max_arroz_crudo_g],
    ['pasta_corta', arrocera.max_pasta_seca_g],
  ] as const) {
    const g = gramosEn('arrocera', (i) => i.id === id) * receta.porciones_max;
    if (g > maximo) errores.push(`${g} g de ${id} no caben en la arrocera (máximo ${maximo})`);
  }

  // Seguridad
  const temperatura = Math.max(0, ...[...pasos.values()].map(({ paso }) => paso.temp_c ?? 0));
  for (const x of receta.ingredientes) {
    const i = ingredientes.get(x.id);
    if (!i) continue;
    if (i.temp_segura_c && temperatura < i.temp_segura_c)
      errores.push(`${x.id} necesita un paso con temp_c de ${i.temp_segura_c} o más`);
    const lugar = x.paso === null ? undefined : pasos.get(x.paso);
    if (i.acido && lugar?.bloque.recurso === 'sarten') {
      const desde = lugar.bloque.pasos.indexOf(lugar.paso);
      const contacto = lugar.bloque.pasos.slice(desde).reduce((s, p) => s + p.min, 0);
      if (contacto > sarten.curado.max_min_acido)
        errores.push(
          `${x.id}: ${contacto} min de ácido en el hierro (máximo ${sarten.curado.max_min_acido})`,
        );
      else
        avisos.push(
          `${x.id} toca el hierro: no se sugiere antes de ${sarten.curado.apta_acidos_desde}`,
        );
    }
  }

  // Tiempos: la receta sola, con una porción y con el máximo
  if (errores.length === 0) {
    for (const porciones of new Set([1, receta.porciones_max])) {
      try {
        const plan = planificar([{ receta, porciones }], config.presupuesto_watts_simultaneo);
        for (const a of plan.advertencias)
          errores.push(`${a.bloqueId} espera ${a.espera} min y aguanta ${a.tolerancia}`);
      } catch (error) {
        errores.push(error instanceof Error ? error.message : String(error));
      }
    }
  }
  return { errores, avisos };
}
