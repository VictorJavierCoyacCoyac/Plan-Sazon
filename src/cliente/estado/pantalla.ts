import { useEffect, useState } from 'react';
import { pedir } from './api.ts';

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
