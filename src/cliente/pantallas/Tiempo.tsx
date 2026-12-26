import { LineaTiempo } from '../componentes/LineaTiempo.tsx';
import { Vacio } from '../componentes/Vacio.tsx';
import { resolver, useComida } from '../estado/comida.ts';
import type { Cocina } from '../estado/recetario.ts';

export function Tiempo({ cocina }: { cocina: Cocina }) {
  const comida = resolver(cocina, useComida());
  if (!comida)
    return (
      <Vacio
        titulo="Línea de tiempo"
        texto="Elige qué vas a cocinar y aquí verás cómo se reparten la sartén, la arrocera y tus manos."
        boton="Armar comida"
        destino="armar"
      />
    );
  const { plan, platos } = comida;
  return (
    <main>
      <h1>Línea de tiempo</h1>
      <p className="nota">{platos.map((p) => p.nombre).join(' + ')}</p>
      <p className="resumen">
        <b>{plan.totalMin} min</b>
        <span>Pico de {plan.picoWatts.toLocaleString('es-MX')} W</span>
      </p>
      <LineaTiempo plan={plan} />
    </main>
  );
}
