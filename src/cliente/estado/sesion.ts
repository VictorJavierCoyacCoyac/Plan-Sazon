import { useSyncExternalStore } from 'react';
import type { Sesion } from '../../compartido/esquemas.ts';
import { proyectar } from '../../motor/sesion.ts';
import { pedir } from './api.ts';

/**
 * La comida en curso vive en el teléfono, así funciona sin conexión.
 * El servidor recibe copia para poder mandar los avisos.
 */
interface Estado {
  sesion: Sesion | null;
  /** Para deshacer el último toque. */
  anterior: Sesion | null;
  sincronizada: boolean;
}

const CLAVE = 'sazon.sesion';
const CLAVE_CANCELAR = 'sazon.cancelar';

function leer(): Estado {
  const vacio = { sesion: null, anterior: null, sincronizada: true };
  try {
    const guardada = localStorage.getItem(CLAVE);
    if (!guardada) return vacio;
    const sesion: Sesion = JSON.parse(guardada);
    // Si una versión nueva de la app ya no la entiende, se descarta.
    proyectar(sesion, Date.now());
    return { sesion, anterior: null, sincronizada: false };
  } catch {
    localStorage.removeItem(CLAVE);
    return vacio;
  }
}

let estado = leer();
const oyentes = new Set<() => void>();

const DESHACER_MS = 10_000;
let caduca: ReturnType<typeof setTimeout> | undefined;

function poner(nuevo: Estado) {
  estado = nuevo;
  if (nuevo.sesion) localStorage.setItem(CLAVE, JSON.stringify(nuevo.sesion));
  else localStorage.removeItem(CLAVE);
  for (const f of oyentes) f();
}

let enCurso: Promise<void> | null = null;

async function mandar() {
  const cancelar = localStorage.getItem(CLAVE_CANCELAR);
  if (cancelar) {
    await pedir('/sesiones/cancelar', { id: cancelar });
    localStorage.removeItem(CLAVE_CANCELAR);
  }
  // Puede cambiar mientras se manda: se repite hasta quedar al día.
  while (estado.sesion && !estado.sincronizada) {
    const enviada = estado.sesion;
    await pedir('/sesiones', enviada, 'PUT');
    if (estado.sesion === enviada) poner({ ...estado, sincronizada: true });
  }
}

export function sincronizar(): Promise<void> {
  enCurso ??= mandar().finally(() => {
    enCurso = null;
  });
  return enCurso;
}
const intentar = () => void sincronizar().catch(() => {});

setInterval(() => {
  if (!estado.sincronizada || localStorage.getItem(CLAVE_CANCELAR)) intentar();
}, 5000);
addEventListener('online', intentar);
intentar();

export function guardar(sesion: Sesion) {
  if (sesion === estado.sesion) return;
  const anterior = estado.sesion?.id === sesion.id ? estado.sesion : null;
  poner({ sesion, anterior, sincronizada: false });
  clearTimeout(caduca);
  caduca = setTimeout(() => poner({ ...estado, anterior: null }), DESHACER_MS);
  intentar();
}

export function deshacer() {
  if (!estado.sesion || !estado.anterior) return;
  const sesion = { ...estado.anterior, revision: estado.sesion.revision + 1 };
  poner({ sesion, anterior: null, sincronizada: false });
  intentar();
}

export function cancelar() {
  if (estado.sesion) localStorage.setItem(CLAVE_CANCELAR, estado.sesion.id);
  poner({ sesion: null, anterior: null, sincronizada: true });
  intentar();
}

export const cerrar = () => poner({ sesion: null, anterior: null, sincronizada: true });

export const useSesion = () =>
  useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => estado,
  );
