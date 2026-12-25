import type { Plan } from '../../motor/planificar.ts';

interface Tramo {
  clave: string;
  inicio: number;
  fin: number;
  tono: string;
  texto: string;
}

/** Dos equipos y tus manos, en el mismo eje de minutos. */
export function LineaTiempo({ plan }: { plan: Plan }) {
  const equipo = (recurso: 'sarten' | 'arrocera') =>
    plan.bloques
      .filter((b) => b.recurso === recurso)
      .flatMap((b) =>
        b.pasos.map(
          (p, i): Tramo => ({
            clave: `${b.recetaId}-${b.bloqueId}-${i}`,
            inicio: p.inicio,
            fin: p.fin,
            tono: p.watts >= 300 ? 'fuerte' : p.watts > 0 ? 'medio' : 'suave',
            texto: `${p.texto} ${p.watts} W`,
          }),
        ),
      );
  const manos = plan.bloques.flatMap((b) =>
    b.pasos
      .filter((p) => p.atencion === 'manos')
      .map(
        (p, i): Tramo => ({
          clave: `${b.recetaId}-${b.bloqueId}-${i}`,
          inicio: p.inicio,
          fin: p.fin,
          tono: 'fuerte',
          texto: p.texto,
        }),
      ),
  );
  const carriles = [
    { id: 'arrocera', nombre: 'Arrocera', tramos: equipo('arrocera') },
    { id: 'sarten', nombre: 'Sartén', tramos: equipo('sarten') },
    { id: 'ninguno', nombre: 'Tus manos', tramos: manos },
  ].filter((c) => c.tramos.length > 0);
  const cada = plan.totalMin > 60 ? 20 : plan.totalMin > 25 ? 10 : 5;
  const marcas = Array.from({ length: Math.ceil(plan.totalMin / cada) }, (_, i) => i * cada).filter(
    (m) => plan.totalMin - m > plan.totalMin * 0.22,
  );
  const pct = (m: number) => `${(m / plan.totalMin) * 100}%`;

  return (
    <figure className="linea" aria-label={`Línea de tiempo de ${plan.totalMin} minutos`}>
      {carriles.map((c) => (
        <div key={c.id} className={`carril r-${c.id}`}>
          <span className="carril-nombre">{c.nombre}</span>
          <div className="carril-pista">
            {c.tramos.map((t) => (
              <span
                key={t.clave}
                className={`tramo ${t.tono}`}
                title={`Min ${t.inicio} a ${t.fin}: ${t.texto}`}
                style={{ left: pct(t.inicio), width: pct(t.fin - t.inicio) }}
              />
            ))}
          </div>
        </div>
      ))}
      <div className="eje" aria-hidden="true">
        {marcas.map((m) => (
          <span key={m} style={{ left: pct(m) }}>
            {m}
          </span>
        ))}
        <span className="eje-fin">{plan.totalMin} min</span>
      </div>
    </figure>
  );
}
