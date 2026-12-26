import { useMemo, useState } from 'react';
import type { Receta } from '../../compartido/esquemas.ts';
import { nutricionReceta } from '../../motor/nutricion.ts';
import { planificar } from '../../motor/planificar.ts';
import { elegir } from '../estado/comida.ts';
import type { Cocina } from '../estado/recetario.ts';
import { irA } from '../estado/ruta.ts';

const MOMENTOS = [
  ['todas', 'Todas'],
  ['desayuno', 'Desayuno'],
  ['comida', 'Comida'],
  ['cena', 'Cena'],
] as const;
const ROLES: [Receta['rol'], string][] = [
  ['fuerte', 'Platos fuertes'],
  ['completo', 'Comidas completas'],
  ['complemento', 'Para la arrocera'],
];

export function Recetas({ cocina }: { cocina: Cocina }) {
  const [momento, setMomento] = useState<(typeof MOMENTOS)[number][0]>('todas');
  const fichas = useMemo(
    () =>
      cocina.recetas.map((receta) => ({
        receta,
        nutricion: nutricionReceta(receta, cocina.porId),
        min: planificar([{ receta, porciones: 1 }], cocina.presupuestoWatts).totalMin,
      })),
    [cocina],
  );
  const visibles = fichas.filter(
    ({ receta }) => momento === 'todas' || receta.momentos.includes(momento),
  );

  return (
    <main>
      <h1>Recetario</h1>
      <fieldset className="filtros">
        <legend className="oculto">Momento del día</legend>
        {MOMENTOS.map(([id, nombre]) => (
          <button
            key={id}
            type="button"
            aria-pressed={momento === id}
            onClick={() => setMomento(id)}
          >
            {nombre}
          </button>
        ))}
      </fieldset>
      {ROLES.map(([rol, titulo]) => {
        const grupo = visibles.filter((f) => f.receta.rol === rol);
        if (grupo.length === 0) return null;
        return (
          <section key={rol}>
            <h2>{titulo}</h2>
            <ul className="lista">
              {grupo.map(({ receta, nutricion, min }) => (
                <li key={receta.id}>
                  <button
                    type="button"
                    className="fila"
                    onClick={() => {
                      elegir(receta.id);
                      irA('armar');
                    }}
                  >
                    <span className="fila-nombre">{receta.nombre}</span>
                    <span className="fila-datos">
                      {min} min · {Math.round(nutricion.porPorcion.kcal)} kcal ·{' '}
                      {Math.round(nutricion.porPorcion.proteina)} g prot.
                      {!nutricion.verificado && ' · estimado'}
                      {!cocina.probadas.includes(receta.id) && ' · sin probar'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
