import { useState } from 'react';
import { useRecetario } from './estado/recetario.ts';
import { useSesion } from './estado/sesion.ts';
import { Armar } from './pantallas/Armar.tsx';
import { Calificar } from './pantallas/Calificar.tsx';
import { Cocinar } from './pantallas/Cocinar.tsx';
import { Recetas } from './pantallas/Recetas.tsx';

export function App() {
  const { cocina, falla, cargar } = useRecetario();
  const { sesion } = useSesion();
  const [elegida, setElegida] = useState<string | null>(null);

  function ir(id: string | null) {
    setElegida(id);
    scrollTo(0, 0);
  }

  // Una comida en curso tiene prioridad: al reabrir la app vuelves a donde ibas.
  if (sesion && sesion.servidaEl === null)
    return <Cocinar key={sesion.id} sesion={sesion} porId={cocina?.porId} />;
  if (sesion)
    return (
      <Calificar
        sesion={sesion}
        alTerminar={() => {
          ir(null);
          void cargar();
        }}
      />
    );

  if (!cocina)
    return (
      <main>
        <h1>Sazón</h1>
        <p role="status">
          {falla ? 'Sin conexión. Revisa que Tailscale esté activo.' : 'Cargando tus recetas…'}
        </p>
        {falla && (
          <button type="button" onClick={cargar}>
            Reintentar
          </button>
        )}
      </main>
    );

  const receta = cocina.recetas.find((r) => r.id === elegida);
  if (receta)
    return <Armar key={receta.id} cocina={cocina} receta={receta} volver={() => ir(null)} />;
  return <Recetas cocina={cocina} abrir={ir} />;
}
