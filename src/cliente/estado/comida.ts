import { useSyncExternalStore } from 'react';
import { planificar } from '../../motor/planificar.ts';
import type { Cocina } from './recetario.ts';

/** Lo que elegiste cocinar. Lo comparten Armar, Línea de tiempo y Cocina. */
export interface Comida {
  recetaId: string;
  companeraId: string | null;
  porciones: number;
}

const CLAVE = 'sazon.comida';

function leer(): Comida | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    if (typeof c?.recetaId !== 'string') return null;
    return {
      recetaId: c.recetaId,
      companeraId: typeof c.companeraId === 'string' ? c.companeraId : null,
      porciones: Number.isInteger(c.porciones) && c.porciones > 0 ? c.porciones : 1,
    };
  } catch {
    return null;
  }
}

let comida = leer();
const oyentes = new Set<() => void>();

function poner(nueva: Comida | null) {
  comida = nueva;
  if (nueva) localStorage.setItem(CLAVE, JSON.stringify(nueva));
  else localStorage.removeItem(CLAVE);
  for (const f of oyentes) f();
}

/** Volver a tocar la misma receta conserva lo que ya habías armado. */
export function elegir(recetaId: string) {
  if (comida?.recetaId !== recetaId) poner({ recetaId, companeraId: null, porciones: 1 });
}

export function cambiarComida(cambio: Partial<Omit<Comida, 'recetaId'>>) {
  if (comida) poner({ ...comida, ...cambio });
}

export const olvidarComida = () => poner(null);

export const useComida = () =>
  useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => comida,
  );

/** La comida con sus recetas y su plan. null si no has elegido o si la receta ya no existe. */
export function resolver(cocina: Cocina, elegida: Comida | null) {
  const receta = cocina.recetas.find((r) => r.id === elegida?.recetaId);
  if (!elegida || !receta) return null;
  const companera =
    receta.rol === 'fuerte'
      ? cocina.recetas.find((r) => r.id === elegida.companeraId && r.rol === 'complemento')
      : undefined;
  const platos = companera ? [receta, companera] : [receta];
  const maximo = Math.min(...platos.map((p) => p.porciones_max));
  const porciones = Math.min(elegida.porciones, maximo);
  const pedidos = platos.map((p) => ({ receta: p, porciones }));
  const plan = planificar(pedidos, cocina.presupuestoWatts);
  return { receta, companera, platos, maximo, porciones, pedidos, plan };
}
