import type { Bloque, Receta, Sesion } from '../compartido/esquemas.ts';
import {
  type Colocado,
  colocar,
  duracion,
  esperaDeMas,
  ordenes,
  type PasoSuelto,
  type Pedido,
  type Pendiente,
  prepararBloques,
} from './planificar.ts';

/** Salto de la búsqueda gruesa de la hora de servir, en segundos. */
const SALTO = 15;
const MARGEN = 60 * 60;

export interface PasoEnVivo extends PasoSuelto {
  indice: number;
  /** Milisegundos desde 1970. */
  inicio: number;
  fin: number;
}

export interface BloqueEnVivo {
  indice: number;
  plato: number;
  bloqueId: string;
  recurso: Bloque['recurso'];
  estado: 'pendiente' | 'activo' | 'terminado';
  inicio: number;
  fin: number;
  pasos: PasoEnVivo[];
  /** Si está pendiente: ya terminó lo que necesita y el equipo está libre. */
  puedeEmpezar: boolean;
}

export interface EnVivo {
  servirEl: number;
  bloques: BloqueEnVivo[];
  /** Todo terminado: toca servir. */
  listo: boolean;
}

/** Las horas se guardan en segundos cerrados: con fracciones, dos bloques seguidos parecen chocar. */
const aSegundo = (ms: number) => Math.floor(ms / 1000) * 1000;

export function crearSesion(
  id: string,
  pedidos: Pedido[],
  presupuestoWatts: number,
  ahora: number,
): Sesion {
  return {
    id,
    revision: 0,
    creada: aSegundo(ahora),
    presupuestoWatts,
    platos: pedidos.map(({ receta, porciones }) => ({ receta, porciones })),
    bloques: prepararBloques(pedidos).map((p) => ({ inicio: null, duraciones: p.duraciones })),
    servidaEl: null,
  };
}

/** Bloques con las duraciones de la sesión, no las de la receta. */
function pendientesDe(sesion: Sesion): Pendiente[] {
  const pendientes = prepararBloques(sesion.platos);
  if (pendientes.length !== sesion.bloques.length) throw new Error('La sesión no coincide');
  return pendientes.map((p, i) => {
    const duraciones = sesion.bloques[i]?.duraciones ?? [];
    if (duraciones.length !== p.pasos.length) throw new Error('La sesión no coincide');
    return { ...p, duraciones };
  });
}

/**
 * Acomoda lo que falta alrededor de lo que ya empezó, para servir lo antes posible.
 * Lo empezado nunca se mueve ni se parte.
 */
function acomodar(sesion: Sesion, ahora: number): { colocados: Colocado[]; servir: number } {
  const s = (ms: number) => Math.ceil((ms - sesion.creada) / 1000);
  const todos = pendientesDe(sesion);
  const fijos: Colocado[] = [];
  const faltan: Pendiente[] = [];
  for (const p of todos) {
    const inicio = sesion.bloques[p.indice]?.inicio ?? null;
    if (inicio === null) faltan.push(p);
    else fijos.push({ pendiente: p, inicio: s(inicio), fin: s(inicio) + duracion(p) });
  }
  const finFijos = Math.max(...fijos.map((f) => f.fin));
  if (faltan.length === 0) return { colocados: fijos, servir: finFijos };

  const desde = s(ahora);
  const base = Math.max(desde, finFijos);
  const tope = base + faltan.reduce((t, p) => t + duracion(p), 0) + MARGEN;
  let mejor: { colocados: Colocado[]; servir: number; deMas: number } | undefined;
  for (const orden of ordenes(faltan)) {
    const probar = (servir: number) =>
      colocar(orden, {
        servir,
        presupuestoWatts: sesion.presupuestoWatts,
        salto: SALTO,
        fijos,
        desde,
      });
    // Servir más tarde solo alarga las esperas: la primera hora posible es la mejor.
    let servir = base;
    while (servir <= tope && !probar(servir)) servir += SALTO;
    if (servir > tope) continue;
    // Se afina al segundo; si no, lo que ya toca saldría como "en 0:10".
    if (servir > base) {
      servir -= SALTO - 1;
      while (!probar(servir)) servir++;
    }
    const colocados = probar(servir);
    if (!colocados) continue;
    const deMas = colocados.reduce((s, c) => s + esperaDeMas(c, colocados, servir), 0);
    if (!mejor || deMas < mejor.deMas) mejor = { colocados, servir, deMas };
    if (deMas === 0) break;
  }
  if (!mejor) throw new Error('No se pudo acomodar lo que falta');
  return mejor;
}

export function proyectar(sesion: Sesion, ahora: number): EnVivo {
  const { colocados, servir } = acomodar(sesion, ahora);
  const ms = (seg: number) => sesion.creada + Math.round(seg * 1000);
  const bloques = colocados
    .map(({ pendiente, inicio, fin }): BloqueEnVivo => {
      const empezado = sesion.bloques[pendiente.indice]?.inicio != null;
      let t = inicio;
      return {
        indice: pendiente.indice,
        plato: platoDe(sesion, pendiente.indice),
        bloqueId: pendiente.bloque.id,
        recurso: pendiente.bloque.recurso,
        estado: !empezado ? 'pendiente' : ms(fin) <= ahora ? 'terminado' : 'activo',
        inicio: ms(inicio),
        fin: ms(fin),
        pasos: pendiente.pasos.map((paso, indice) => {
          const desde = t;
          t += pendiente.duraciones[indice] ?? 0;
          return { ...paso, indice, inicio: ms(desde), fin: ms(t) };
        }),
        puedeEmpezar: false,
      };
    })
    .sort((a, b) => a.inicio - b.inicio || a.indice - b.indice);
  for (const b of bloques) {
    if (b.estado !== 'pendiente') continue;
    const previos = colocados
      .filter((c) => c.pendiente.sucesores.includes(b.indice))
      .map((c) => c.pendiente.indice);
    b.puedeEmpezar = bloques.every(
      (o) =>
        (!previos.includes(o.indice) || o.estado === 'terminado') &&
        (o.estado !== 'activo' || b.recurso === 'ninguno' || o.recurso !== b.recurso),
    );
  }
  return {
    servirEl: ms(servir),
    bloques,
    listo: bloques.every((b) => b.estado === 'terminado'),
  };
}

function platoDe(sesion: Sesion, indice: number): number {
  let quedan = indice;
  return sesion.platos.findIndex(({ receta }) => {
    if (quedan < receta.bloques.length) return true;
    quedan -= receta.bloques.length;
    return false;
  });
}

export const pasoActual = (b: BloqueEnVivo, ahora: number) =>
  b.estado === 'activo' ? b.pasos.find((p) => ahora < p.fin) : undefined;

function cambiar(
  sesion: Sesion,
  indice: number,
  f: (b: Sesion['bloques'][number]) => Sesion['bloques'][number],
): Sesion {
  return {
    ...sesion,
    revision: sesion.revision + 1,
    bloques: sesion.bloques.map((b, i) => (i === indice ? f(b) : b)),
  };
}

export function empezarBloque(sesion: Sesion, indice: number, ahora: number): Sesion {
  if (sesion.bloques[indice]?.inicio !== null) return sesion;
  return cambiar(sesion, indice, (b) => ({ ...b, inicio: aSegundo(ahora) }));
}

function conPasoActual(
  sesion: Sesion,
  indice: number,
  ahora: number,
  nueva: (segundos: number, transcurridos: number) => number,
): Sesion {
  const bloque = proyectar(sesion, ahora).bloques.find((b) => b.indice === indice);
  const paso = bloque && pasoActual(bloque, ahora);
  if (!paso) return sesion;
  return cambiar(sesion, indice, (b) => ({
    ...b,
    duraciones: b.duraciones.map((d, i) =>
      i === paso.indice ? Math.max(1, nueva(d, Math.round((ahora - paso.inicio) / 1000))) : d,
    ),
  }));
}

/** "+1 min": alarga el paso actual. Lo que sigue en el mismo equipo se recorre sin partirse. */
export const alargarPaso = (sesion: Sesion, indice: number, ahora: number, segundos = 60) =>
  conPasoActual(sesion, indice, ahora, (d) => d + segundos);

/** "Listo": el paso termina ahora y empieza el siguiente. */
export const terminarPaso = (sesion: Sesion, indice: number, ahora: number) =>
  conPasoActual(sesion, indice, ahora, (_, transcurridos) => transcurridos);

export const servir = (sesion: Sesion, ahora: number): Sesion => ({
  ...sesion,
  revision: sesion.revision + 1,
  servidaEl: ahora,
});

/** Gramos que entran en un paso, ya repartidos por tanda. */
export function ingredientesDelPaso(
  receta: Receta,
  porciones: number,
  paso: { id: string; tanda: number | null } | null,
) {
  const tanda = receta.bloques.find((b) => b.pasos.some((p) => p.id === paso?.id))?.tanda;
  const enEste =
    paso?.tanda && tanda
      ? Math.min(tanda.porciones, porciones - tanda.porciones * (paso.tanda - 1))
      : porciones;
  return receta.ingredientes
    .filter((i) => i.paso === (paso?.id ?? null))
    .map((i) => ({ ...i, g: (i.g / receta.porciones) * enEste }));
}

export interface Aviso {
  id: string;
  /** Milisegundos desde 1970. */
  hora: number;
  titulo: string;
  texto: string;
  recurso: Bloque['recurso'];
  /** Los de inicio se mandan una sola vez aunque el bloque se atrase. */
  unaVez: boolean;
}

export const NOMBRE_RECURSO = { sarten: 'Sartén', arrocera: 'Arrocera', ninguno: 'Tú' } as const;
const LAVAR_DESPUES_MS = 10 * 60_000;

/** Todo lo que hay que avisar de aquí en adelante. */
export function avisosDe(sesion: Sesion, ahora: number): Aviso[] {
  if (sesion.servidaEl !== null) {
    const usaSarten = sesion.platos.some((p) =>
      p.receta.bloques.some((b) => b.recurso === 'sarten'),
    );
    if (!usaSarten) return [];
    return [
      {
        id: 'lavar',
        recurso: 'sarten',
        hora: sesion.servidaEl + LAVAR_DESPUES_MS,
        titulo: 'Lava la sartén tibia',
        texto:
          'Agua caliente y cepillo. Sécala a 120-300 W por 1 o 2 min y pon una capa mínima de aceite.',
        unaVez: true,
      },
    ];
  }
  const { bloques, servirEl } = proyectar(sesion, ahora);
  const avisos: Aviso[] = [];
  for (const b of bloques) {
    const nombre = NOMBRE_RECURSO[b.recurso];
    if (b.estado === 'pendiente') {
      avisos.push({
        id: `inicio-${b.indice}`,
        recurso: b.recurso,
        hora: b.inicio,
        titulo: `Empieza: ${nombre}`,
        texto: b.pasos[0]?.texto ?? '',
        unaVez: true,
      });
      continue;
    }
    b.pasos.forEach((p, i) => {
      const siguiente = b.pasos[i + 1];
      if (p.fin <= ahora || (!siguiente && p.fin === servirEl)) return;
      avisos.push({
        id: `fin-${b.indice}-${i}`,
        recurso: b.recurso,
        hora: p.fin,
        titulo: siguiente ? `${nombre}: siguiente paso` : `${nombre}: terminó`,
        texto: siguiente?.texto ?? 'Ya puedes seguir con lo demás.',
        unaVez: false,
      });
    });
  }
  if (bloques.every((b) => b.estado !== 'pendiente')) {
    avisos.push({
      id: 'servir',
      recurso: 'ninguno',
      hora: servirEl,
      titulo: 'A servir',
      texto: sesion.platos.map((p) => p.receta.nombre).join(' + '),
      unaVez: false,
    });
  }
  return avisos.filter((a) => a.hora > ahora || a.unaVez).sort((a, b) => a.hora - b.hora);
}
