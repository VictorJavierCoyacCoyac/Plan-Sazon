import { usePush } from '../estado/push.ts';

/** Permiso para avisar con el teléfono bloqueado. */
export function Avisos() {
  const { estado, error, activar, probar } = usePush();
  if (estado === 'revisando') return null;
  return (
    <section className="avisos">
      <h2>Avisos con el teléfono bloqueado</h2>
      {estado === 'activo' && (
        <>
          <p>Activos. Te aviso al terminar cada paso.</p>
          <button type="button" className="suave" onClick={probar}>
            Mandar uno de prueba
          </button>
        </>
      )}
      {estado === 'apagado' && (
        <>
          <p>Sin ellos, los temporizadores solo suenan con la app abierta.</p>
          <button type="button" className="suave" onClick={activar}>
            Activar avisos
          </button>
        </>
      )}
      {estado === 'instalar' && (
        <p>
          En Safari toca Compartir y luego <strong>Agregar a pantalla de inicio</strong>. Abre Sazón
          desde ese ícono y aquí podrás activarlos.
        </p>
      )}
      {estado === 'bloqueado' && (
        <p>Están bloqueados. Actívalos en Ajustes del teléfono, Notificaciones, Sazón.</p>
      )}
      {estado === 'no-se-puede' && (
        <p>Este navegador no los permite. Deja la app abierta mientras cocinas.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
