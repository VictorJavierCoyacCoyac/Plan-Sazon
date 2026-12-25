import type { Bloque, Paso, Receta } from '../compartido/esquemas.ts';

export interface PasoPlaneado extends Paso {
  inicio: number;
  fin: number;
  /** 1, 2… si el paso se repite por tandas; null si no. */
  tanda: number | null;
}

export interface BloquePlaneado {
  recetaId: string;
  bloqueId: string;
  recurso: Bloque['recurso'];
  inicio: number;
  fin: number;
  /** Minutos que espera terminado antes de servirse o de seguir. */
  espera: number;
  pasos: PasoPlaneado[];
}

export interface Plan {
  /** Minuto en que se sirve; el plan empieza en 0. */
  totalMin: number;
  secuenciaMin: number;
  picoWatts: number;
  bloques: BloquePlaneado[];
  /** Si no está vacía, algún bloque espera de más: la combinación se descarta. */
  advertencias: { recetaId: string; bloqueId: string; espera: number; tolerancia: number }[];
}

export interface Pedido {
  receta: Receta;
  porciones: number;
}

export type PasoSuelto = Paso & { tanda: number | null };

export interface Pendiente {
  indice: number;
  recetaId: string;
  bloque: Bloque;
  pasos: PasoSuelto[];
  /** Segundos de cada paso. */
  duraciones: number[];
  /** Índices de los bloques que dependen de este. */
  sucesores: number[];
}

/** Bloque con hora. Todo en segundos. */
export interface Colocado {
  pendiente: Pendiente;
  inicio: number;
  fin: number;
}

const MAX_ORDENES = 2000;

/** Repite seguidos los pasos de cocción cuando las porciones no caben en una tanda. */
export function expandirTandas(bloque: Bloque, porciones: number): PasoSuelto[] {
  const { tanda, pasos } = bloque;
  const veces = tanda ? Math.ceil(porciones / tanda.porciones) : 1;
  if (!tanda || veces === 1) return pasos.map((p) => ({ ...p, tanda: null }));
  const repetidos = pasos.filter((p) => tanda.repetir.includes(p.id));
  const primero = pasos.findIndex((p) => tanda.repetir.includes(p.id));
  const salida: PasoSuelto[] = pasos.slice(0, primero).map((p) => ({ ...p, tanda: null }));
  for (let n = 1; n <= veces; n++) salida.push(...repetidos.map((p) => ({ ...p, tanda: n })));
  salida.push(...pasos.slice(primero + repetidos.length).map((p) => ({ ...p, tanda: null })));
  return salida;
}

export function prepararBloques(pedidos: Pedido[]): Pendiente[] {
  const pendientes: Pendiente[] = [];
  for (const { receta, porciones } of pedidos) {
    if (!Number.isInteger(porciones) || porciones < 1 || porciones > receta.porciones_max) {
      throw new RangeError(`${receta.id}: de 1 a ${receta.porciones_max} porciones`);
    }
    const base = pendientes.length;
    receta.bloques.forEach((bloque, i) => {
      const pasos = expandirTandas(bloque, porciones);
      pendientes.push({
        indice: base + i,
        recetaId: receta.id,
        bloque,
        pasos,
        duraciones: pasos.map((p) => p.min * 60),
        sucesores: receta.bloques.flatMap((b, j) =>
          b.depende_de.includes(bloque.id) ? [base + j] : [],
        ),
      });
    });
  }
  return pendientes;
}

export const duracion = (p: Pendiente) => p.duraciones.reduce((s, d) => s + d, 0);

function prioridad(a: Pendiente, b: Pendiente): number {
  return (
    Number(a.bloque.recurso === 'ninguno') - Number(b.bloque.recurso === 'ninguno') ||
    a.bloque.tolerancia_min - b.bloque.tolerancia_min ||
    duracion(b) - duracion(a) ||
    a.indice - b.indice
  );
}

/**
 * Órdenes en que se pueden colocar los bloques, de atrás hacia adelante.
 * El primero es el de la regla del plan (docs/PLAN.md 4.4).
 */
export function* ordenes(faltan: Pendiente[], puestos: Pendiente[] = []): Generator<Pendiente[]> {
  if (faltan.length === 0) {
    yield puestos;
    return;
  }
  const listos = faltan
    .filter((p) => p.sucesores.every((s) => !faltan.some((q) => q.indice === s)))
    .sort(prioridad);
  for (const p of listos) {
    yield* ordenes(
      faltan.filter((q) => q !== p),
      [...puestos, p],
    );
  }
}

interface Tramo {
  desde: number;
  hasta: number;
  manos: boolean;
  watts: number;
  equipo: Bloque['recurso'];
}

function tramos({ pasos, bloque, duraciones }: Pendiente, inicio: number): Tramo[] {
  let t = inicio;
  return pasos.map((paso, i) => {
    const desde = t;
    t += duraciones[i] ?? 0;
    return {
      desde,
      hasta: t,
      manos: paso.atencion === 'manos',
      watts: paso.watts,
      equipo: bloque.recurso,
    };
  });
}

function choca(nuevos: Tramo[], ocupados: Tramo[], presupuestoWatts: number): boolean {
  return nuevos.some((n) => {
    const juntos = ocupados.filter((o) => o.desde < n.hasta && n.desde < o.hasta);
    if (
      juntos.some((o) => (n.manos && o.manos) || (n.equipo !== 'ninguno' && n.equipo === o.equipo))
    )
      return true;
    // La suma de watts solo puede subir donde empieza un tramo.
    return [n.desde, ...juntos.map((o) => o.desde)].some(
      (t) =>
        t >= n.desde &&
        n.watts + juntos.reduce((w, o) => w + (o.desde <= t && t < o.hasta ? o.watts : 0), 0) >
          presupuestoWatts,
    );
  });
}

/**
 * Coloca los bloques en ese orden, de atrás hacia adelante desde la hora de servir.
 * `fijos` ya empezaron y no se mueven. Devuelve null si algo tendría que empezar antes de `desde`.
 */
export function colocar(
  orden: Pendiente[],
  opciones: {
    servir: number;
    presupuestoWatts: number;
    /** Cuánto se recorre cada vez que choca, en segundos. */
    salto: number;
    fijos?: Colocado[];
    desde?: number;
  },
): Colocado[] | null {
  const {
    servir,
    presupuestoWatts,
    salto,
    fijos = [],
    desde = Number.NEGATIVE_INFINITY,
  } = opciones;
  const colocados = [...fijos];
  const ocupados = fijos.flatMap((f) => tramos(f.pendiente, f.inicio));
  for (const p of orden) {
    const minimo = Math.max(
      desde,
      ...fijos.filter((f) => f.pendiente.sucesores.includes(p.indice)).map((f) => f.fin),
    );
    const sucesores = colocados.filter((c) => p.sucesores.includes(c.pendiente.indice));
    let inicio = Math.min(servir, ...sucesores.map((c) => c.inicio)) - duracion(p);
    // Termina siempre: antes del primer tramo ocupado ya no hay con qué chocar.
    while (inicio >= minimo && choca(tramos(p, inicio), ocupados, presupuestoWatts))
      inicio -= salto;
    if (inicio < minimo) return null;
    ocupados.push(...tramos(p, inicio));
    colocados.push({ pendiente: p, inicio, fin: inicio + duracion(p) });
  }
  return colocados;
}

/** Segundos que un bloque espera terminado, hasta el siguiente que depende de él o hasta servir. */
export function esperaDe(c: Colocado, todos: Colocado[], servir: number): number {
  const sucesores = todos.filter((o) => c.pendiente.sucesores.includes(o.pendiente.indice));
  return Math.min(servir, ...sucesores.map((o) => o.inicio)) - c.fin;
}

export const esperaDeMas = (c: Colocado, todos: Colocado[], servir: number) =>
  Math.max(0, esperaDe(c, todos, servir) - c.pendiente.bloque.tolerancia_min * 60);

function armarPlan(colocados: Colocado[]): Plan {
  const origen = Math.min(0, ...colocados.map((c) => c.inicio));
  const minuto = (s: number) => (s - origen) / 60;
  const todos = colocados.flatMap((c) => tramos(c.pendiente, c.inicio));
  return {
    totalMin: minuto(0),
    secuenciaMin: colocados.reduce((s, c) => s + duracion(c.pendiente), 0) / 60,
    picoWatts: Math.max(
      0,
      ...todos.map(({ desde: t }) =>
        todos.reduce((w, o) => w + (o.desde <= t && t < o.hasta ? o.watts : 0), 0),
      ),
    ),
    advertencias: colocados
      .filter((c) => esperaDeMas(c, colocados, 0) > 0)
      .map((c) => ({
        recetaId: c.pendiente.recetaId,
        bloqueId: c.pendiente.bloque.id,
        espera: esperaDe(c, colocados, 0) / 60,
        tolerancia: c.pendiente.bloque.tolerancia_min,
      })),
    bloques: colocados
      .map((c) => {
        const { pasos, bloque, recetaId } = c.pendiente;
        const horas = tramos(c.pendiente, c.inicio);
        return {
          recetaId,
          bloqueId: bloque.id,
          recurso: bloque.recurso,
          inicio: minuto(c.inicio),
          fin: minuto(c.fin),
          espera: esperaDe(c, colocados, 0) / 60,
          pasos: pasos.map((paso, i) => ({
            ...paso,
            inicio: minuto(horas[i]?.desde ?? 0),
            fin: minuto(horas[i]?.hasta ?? 0),
          })),
        };
      })
      .sort((a, b) => a.inicio - b.inicio || a.fin - b.fin),
  };
}

/**
 * Coordina sartén, arrocera y manos hacia atrás desde la hora de servir.
 * Si el orden normal deja advertencias, prueba otros; si ninguno sirve, devuelve
 * el primero con sus advertencias para que quien llama lo descarte.
 */
export function planificar(pedidos: Pedido[], presupuestoWatts: number): Plan {
  const pendientes = prepararBloques(pedidos);
  for (const p of pendientes) {
    const paso = p.pasos.find((s) => s.watts > presupuestoWatts);
    if (paso) throw new RangeError(`${p.recetaId}/${paso.id}: ${paso.watts} W rebasa el límite`);
  }
  let primero: Plan | undefined;
  let intentos = 0;
  for (const orden of ordenes(pendientes)) {
    const colocados = colocar(orden, { servir: 0, presupuestoWatts, salto: 60 });
    if (!colocados) continue;
    const plan = armarPlan(colocados);
    if (plan.advertencias.length === 0) return plan;
    primero ??= plan;
    if (++intentos >= MAX_ORDENES) break;
  }
  if (!primero) throw new Error('Los bloques dependen unos de otros en círculo');
  return primero;
}
