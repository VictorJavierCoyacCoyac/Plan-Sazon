import { useSyncExternalStore } from 'react';

export const PESTANAS = ['recetas', 'armar', 'tiempo', 'cocina', 'historial'] as const;
export type Pestana = (typeof PESTANAS)[number];

/** La pestaña vive en la dirección, así el botón de regresar funciona. */
const leer = (): Pestana => PESTANAS.find((p) => `#${p}` === location.hash) ?? 'recetas';

export function irA(pestana: Pestana) {
  if (leer() !== pestana) location.hash = pestana;
  scrollTo(0, 0);
}

export const usePestana = () =>
  useSyncExternalStore((f) => {
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, leer);
