import { irA, type Pestana } from '../estado/ruta.ts';

export function Vacio({
  titulo,
  texto,
  boton,
  destino,
}: {
  titulo: string;
  texto: string;
  boton: string;
  destino: Pestana;
}) {
  return (
    <main>
      <h1>{titulo}</h1>
      <section className="vacio">
        <p>{texto}</p>
        <button type="button" onClick={() => irA(destino)}>
          {boton}
        </button>
      </section>
    </main>
  );
}
