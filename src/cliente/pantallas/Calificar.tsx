import { useState } from 'react';
import type { Sesion } from '../../compartido/esquemas.ts';
import { pedir } from '../estado/api.ts';
import { cerrar, sincronizar } from '../estado/sesion.ts';

export function Calificar({ sesion, alTerminar }: { sesion: Sesion; alTerminar: () => void }) {
  const [calificacion, setCalificacion] = useState(0);
  const [nota, setNota] = useState('');
  const [falla, setFalla] = useState(false);
  const usaSarten = sesion.platos.some((p) => p.receta.bloques.some((b) => b.recurso === 'sarten'));

  async function enviar() {
    setFalla(false);
    try {
      await sincronizar();
      await pedir('/sesiones/calificar', { sesionId: sesion.id, calificacion, nota: nota.trim() });
      cerrar();
      alTerminar();
    } catch {
      setFalla(true);
    }
  }

  return (
    <main>
      <h1>Buen provecho</h1>
      {usaSarten && (
        <p>
          En 10 minutos te recuerdo lavar la sartén: agua caliente y cepillo, sécala a 120-300 W por
          1 o 2 min y pon una capa mínima de aceite.
        </p>
      )}
      <p>
        Si guardas algo, al refrigerador antes de 2 horas; antes de 1 hora si hace más de 32 °C.
      </p>
      <fieldset className="filtros calificacion">
        <legend>¿Qué tal quedó?</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={calificacion === n}
            onClick={() => setCalificacion(n)}
          >
            {n}
          </button>
        ))}
      </fieldset>
      <p className="nota">1 = no la repito · 5 = de mis favoritas</p>
      <label className="campo">
        ¿Los tiempos quedaron bien? ¿Cambiarías algo?
        <textarea
          rows={3}
          maxLength={500}
          value={nota}
          onChange={(e) => setNota(e.currentTarget.value)}
        />
      </label>
      <button type="button" className="ancho" disabled={calificacion === 0} onClick={enviar}>
        Guardar
      </button>
      {falla && (
        <p role="alert">No se pudo guardar. Revisa que Tailscale esté activo e intenta otra vez.</p>
      )}
      <button
        type="button"
        className="texto ancho"
        onClick={() => {
          cerrar();
          alTerminar();
        }}
      >
        Ahora no
      </button>
    </main>
  );
}
