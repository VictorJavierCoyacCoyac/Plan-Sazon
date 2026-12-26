import type { ReactNode } from 'react';
import type { Pestana } from '../estado/ruta.ts';

const PESTANAS: { id: Pestana; corto: string; largo: string; icono: ReactNode }[] = [
  {
    id: 'recetas',
    corto: 'Recetas',
    largo: 'Recetario',
    icono: <path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 2h13M8 8h7" />,
  },
  {
    id: 'armar',
    corto: 'Armar',
    largo: 'Armar comida',
    icono: (
      <>
        <circle cx="10" cy="13" r="6" />
        <path d="M14.5 8.5 21 2" />
      </>
    ),
  },
  {
    id: 'tiempo',
    corto: 'Tiempo',
    largo: 'Línea de tiempo',
    icono: <path d="M4 6h9M8 12h12M4 18h7" />,
  },
  {
    id: 'cocina',
    corto: 'Cocina',
    largo: 'Modo cocina',
    icono: (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9 2h6" />
      </>
    ),
  },
  {
    id: 'historial',
    corto: 'Historial',
    largo: 'Historial y ajustes',
    icono: <path d="M5 20V10M12 20V4M19 20v-7" />,
  },
];

/** Pestañas arriba en computadora; barra inferior en el teléfono. */
export function Navegacion({
  actual,
  enCurso,
  cocinando,
}: {
  actual: Pestana;
  /** Hay una comida empezada: se marca la pestaña Cocina. */
  enCurso: boolean;
  /** En el teléfono, Modo cocina ocupa toda la pantalla. */
  cocinando: boolean;
}) {
  return (
    <header className={`cabecera ${cocinando ? 'cocinando' : ''}`}>
      <div className="marca">
        <img src="/icono.svg" alt="" width="40" height="40" />
        Sazón
      </div>
      <nav aria-label="Pestañas" className="pestanas">
        {PESTANAS.map((p) => (
          <a key={p.id} href={`#${p.id}`} aria-current={p.id === actual ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {p.icono}
            </svg>
            <span className="corto">{p.corto}</span>
            <span className="largo">{p.largo}</span>
            {p.id === 'cocina' && enCurso && (
              <span className="en-curso">
                <span className="oculto">, comida en curso</span>
              </span>
            )}
          </a>
        ))}
      </nav>
    </header>
  );
}
