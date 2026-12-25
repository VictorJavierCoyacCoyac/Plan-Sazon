import { useCallback, useEffect, useState } from 'react';
import { pedir } from './api.ts';

export type EstadoPush =
  'revisando' | 'instalar' | 'no-se-puede' | 'bloqueado' | 'apagado' | 'activo';

const esIOS = () =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches;

const registrar = (s: PushSubscription) => pedir('/push/suscribir', s.toJSON());

const enBase64 = (b: ArrayBuffer | null) =>
  btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

async function averiguar(): Promise<EstadoPush> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return esIOS() && !instalada() ? 'instalar' : 'no-se-puede';
  if (Notification.permission === 'denied') return 'bloqueado';
  const registro = await navigator.serviceWorker.getRegistration();
  const suscripcion = await registro?.pushManager.getSubscription();
  if (!suscripcion || Notification.permission !== 'granted') return 'apagado';
  try {
    const { llave } = await pedir<{ llave: string }>('/push/llave');
    // Hecha con las llaves de otro servidor: ya no sirve y hay que activar de nuevo.
    if (enBase64(suscripcion.options.applicationServerKey) !== llave) return 'apagado';
    await registrar(suscripcion);
  } catch {
    // Sin conexión: se revisa la próxima vez.
  }
  return 'activo';
}

export function usePush() {
  const [estado, setEstado] = useState<EstadoPush>('revisando');
  const [error, setError] = useState('');
  useEffect(() => {
    averiguar().then(setEstado, () => setEstado('no-se-puede'));
  }, []);

  /** Debe llamarse desde un toque: iOS no muestra el permiso de otra forma. */
  const activar = useCallback(async () => {
    setError('');
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setEstado(Notification.permission === 'denied' ? 'bloqueado' : 'apagado');
        return;
      }
      const { llave } = await pedir<{ llave: string }>('/push/llave');
      const registro = await navigator.serviceWorker.ready;
      // Si quedó una suscripción con las llaves de otro servidor, no sirve.
      await (await registro.pushManager.getSubscription())?.unsubscribe();
      const suscripcion = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: llave,
      });
      await registrar(suscripcion);
      setEstado('activo');
    } catch {
      setError('No se pudieron activar. Revisa tu conexión e intenta otra vez.');
    }
  }, []);

  const probar = useCallback(async () => {
    setError('');
    try {
      const { enviados } = await pedir<{ enviados: number }>('/push/probar', {});
      if (enviados === 0) {
        setEstado('apagado');
        setError('El aviso no salió. Actívalos de nuevo.');
      }
    } catch {
      setError('No hay conexión con el servidor.');
    }
  }, []);

  return { estado, error, activar, probar };
}
