import { useEffect, useRef, useState } from 'react';
import type { Sesion } from '../../compartido/esquemas.ts';
import { avisosDe } from '../../motor/sesion.ts';
import { pedir } from './api.ts';
import { sonar } from './sonido.ts';

export function useAhora(cadaMs = 500): number {
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    const poner = () => setAhora(Date.now());
    const reloj = setInterval(poner, cadaMs);
    document.addEventListener('visibilitychange', poner);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', poner);
    };
  }, [cadaMs]);
  return ahora;
}

/** Suena lo que venció desde el último tic, en cualquier pestaña. */
export function useSonidoDeCocina(sesion: Sesion | null) {
  const previo = useRef(0);
  useEffect(() => {
    if (!sesion) return;
    previo.current ||= Date.now();
    const revisar = () => {
      const desde = previo.current;
      const ahora = Date.now();
      previo.current = ahora;
      // Tras un bloqueo largo ya avisó el push; no hace falta sonar todo junto.
      if (ahora <= desde || ahora - desde > 10_000) return;
      const vencidos = avisosDe(sesion, desde).filter((a) => a.hora > desde && a.hora <= ahora);
      const primero = vencidos.find((a) => a.recurso === 'sarten') ?? vencidos[0];
      if (primero) sonar(primero.recurso);
    };
    const reloj = setInterval(revisar, 500);
    return () => clearInterval(reloj);
  }, [sesion]);
}

/** Mantiene la pantalla encendida y le dice al servidor si la estás viendo. */
export function usePantallaDeCocina() {
  useEffect(() => {
    let bloqueo: WakeLockSentinel | null = null;
    let montada = true;
    const avisar = () => {
      const visible = document.visibilityState === 'visible';
      pedir('/sesiones/vista', { visible }).catch(() => {});
    };
    const alCambiar = async () => {
      avisar();
      if (document.visibilityState !== 'visible') return;
      try {
        const nuevo = await navigator.wakeLock?.request('screen');
        if (montada) bloqueo = nuevo ?? null;
        else void nuevo?.release();
      } catch {
        // Ahorro de batería u otro motivo: los avisos push siguen sirviendo.
      }
    };
    void alCambiar();
    const latido = setInterval(() => {
      if (document.visibilityState === 'visible') avisar();
    }, 5000);
    document.addEventListener('visibilitychange', alCambiar);
    return () => {
      montada = false;
      clearInterval(latido);
      document.removeEventListener('visibilitychange', alCambiar);
      void bloqueo?.release();
      pedir('/sesiones/vista', { visible: false }).catch(() => {});
    };
  }, []);
}
