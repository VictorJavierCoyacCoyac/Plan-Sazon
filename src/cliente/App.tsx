import { useEffect } from 'react';
import { Navegacion } from './componentes/Navegacion.tsx';
import { Vacio } from './componentes/Vacio.tsx';
import { olvidarComida } from './estado/comida.ts';
import { useSonidoDeCocina } from './estado/pantalla.ts';
import { useRecetario } from './estado/recetario.ts';
import { irA, usePestana } from './estado/ruta.ts';
import { useSesion } from './estado/sesion.ts';
import { Armar } from './pantallas/Armar.tsx';
import { Calificar } from './pantallas/Calificar.tsx';
import { Cocinar } from './pantallas/Cocinar.tsx';
import { Historial } from './pantallas/Historial.tsx';
import { Recetas } from './pantallas/Recetas.tsx';
import { Tiempo } from './pantallas/Tiempo.tsx';

export function App() {
  const { cocina, falla, cargar } = useRecetario();
  const { sesion } = useSesion();
  const pestana = usePestana();
  const cocinando = sesion !== null && sesion.servidaEl === null;
  useSonidoDeCocina(cocinando ? sesion : null);

  // Solo al abrir: si hay una comida en curso, vuelves a donde ibas.
  useEffect(() => {
    if (sesion) irA('cocina');
  }, []);

  function pantalla() {
    if (pestana === 'historial') return <Historial />;
    // No espera al recetario: la sesión ya lleva sus recetas.
    if (pestana === 'cocina') {
      if (!sesion)
        return (
          <Vacio
            titulo="Modo cocina"
            texto="No tienes ninguna comida en curso."
            boton="Armar comida"
            destino="armar"
          />
        );
      if (cocinando) return <Cocinar key={sesion.id} sesion={sesion} porId={cocina?.porId} />;
      return (
        <Calificar
          sesion={sesion}
          alTerminar={() => {
            olvidarComida();
            irA('recetas');
            void cargar();
          }}
        />
      );
    }
    if (!cocina) return <Cargando falla={falla} reintentar={cargar} />;
    if (pestana === 'armar') return <Armar cocina={cocina} hayComida={sesion !== null} />;
    if (pestana === 'tiempo') return <Tiempo cocina={cocina} />;
    return <Recetas cocina={cocina} />;
  }

  return (
    <>
      <Navegacion
        actual={pestana}
        enCurso={sesion !== null}
        cocinando={cocinando && pestana === 'cocina'}
      />
      {pantalla()}
    </>
  );
}

function Cargando({ falla, reintentar }: { falla: boolean; reintentar: () => void }) {
  return (
    <main>
      <h1>Sazón</h1>
      <p role="status">
        {falla ? 'Sin conexión. Revisa que Tailscale esté activo.' : 'Cargando tus recetas…'}
      </p>
      {falla && (
        <button type="button" onClick={reintentar}>
          Reintentar
        </button>
      )}
    </main>
  );
}
