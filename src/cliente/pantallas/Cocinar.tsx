import { useEffect, useRef, useState } from 'react';
import type { Ingrediente, Sesion } from '../../compartido/esquemas.ts';
import { consejoDelPaso } from '../../motor/consejos.ts';
import {
  alargarPaso,
  avisosDe,
  type BloqueEnVivo,
  empezarBloque,
  ingredientesDelPaso,
  NOMBRE_RECURSO,
  type PasoEnVivo,
  pasoActual,
  proyectar,
  servir,
  terminarPaso,
} from '../../motor/sesion.ts';
import { Ingredientes } from '../componentes/Ingredientes.tsx';
import { useAhora, usePantallaDeCocina } from '../estado/pantalla.ts';
import { cancelar, deshacer, guardar, useSesion } from '../estado/sesion.ts';
import { prepararSonido, sonar } from '../estado/sonido.ts';
import { cuenta, hora, minutos } from '../formato.ts';

type PorId = ReadonlyMap<string, Ingrediente> | undefined;

function potencia({ recurso }: BloqueEnVivo, { watts }: PasoEnVivo): string | null {
  if (recurso === 'sarten') return watts > 0 ? `${watts} W` : 'Parrilla apagada';
  if (recurso === 'arrocera' && watts > 0) return watts >= 300 ? 'Cook' : 'Warm';
  return null;
}

function DetallePaso({
  sesion,
  bloque,
  paso,
  porId,
}: {
  sesion: Sesion;
  bloque: BloqueEnVivo;
  paso: PasoEnVivo;
  porId: PorId;
}) {
  const plato = sesion.platos[bloque.plato];
  if (!plato) return null;
  const consejo = consejoDelPaso(plato.receta, paso.id);
  return (
    <>
      <p className="paso-texto">{paso.texto}</p>
      <Ingredientes
        items={ingredientesDelPaso(plato.receta, plato.porciones, paso)}
        porId={porId}
      />
      {paso.temp_c && (
        <p className="temperatura">Al terminar, el centro debe llegar a {paso.temp_c} °C.</p>
      )}
      {paso.senal && <p className="senal">Fíjate: {paso.senal}</p>}
      {consejo && <p className="consejo">{consejo.texto}</p>}
    </>
  );
}

function Etiqueta({
  sesion,
  bloque,
  paso,
}: {
  sesion: Sesion;
  bloque: BloqueEnVivo;
  paso: PasoEnVivo;
}) {
  const w = potencia(bloque, paso);
  return (
    <p className="etiqueta">
      <span className="recurso">{NOMBRE_RECURSO[bloque.recurso]}</span>
      {w && <b className="potencia">{w}</b>}
      {paso.tanda && <span>Tanda {paso.tanda}</span>}
      {sesion.platos.length > 1 && bloque.recurso === 'ninguno' && (
        <span>{sesion.platos[bloque.plato]?.receta.nombre}</span>
      )}
    </p>
  );
}

export function Cocinar({ sesion, porId }: { sesion: Sesion; porId: PorId }) {
  const ahora = useAhora();
  const { anterior, sincronizada } = useSesion();
  const [sinSonido, setSinSonido] = useState(false);
  const previo = useRef(ahora);
  usePantallaDeCocina();

  // Suena lo que venció desde el último tic.
  useEffect(() => {
    const desde = previo.current;
    previo.current = ahora;
    // Tras un bloqueo largo ya avisó el push; no hace falta sonar todo junto.
    if (ahora <= desde || ahora - desde > 10_000) return;
    const vencidos = avisosDe(sesion, desde).filter((a) => a.hora > desde && a.hora <= ahora);
    const primero = vencidos.find((a) => a.recurso === 'sarten') ?? vencidos[0];
    if (primero) sonar(primero.recurso);
  }, [ahora, sesion]);

  // Al reabrir la app, iOS pide un toque para volver a sonar.
  useEffect(() => {
    setSinSonido(!navigator.userActivation?.hasBeenActive);
  }, []);

  const { bloques, servirEl, listo } = proyectar(sesion, ahora);
  const activos = bloques
    .flatMap((b) => {
      const paso = pasoActual(b, ahora);
      return paso ? [{ b, paso }] : [];
    })
    .sort(
      (x, y) =>
        Number(y.paso.atencion === 'manos') - Number(x.paso.atencion === 'manos') ||
        Number(y.b.recurso === 'sarten') - Number(x.b.recurso === 'sarten'),
    );
  const pendientes = bloques.filter((b) => b.estado === 'pendiente');
  const tocan = pendientes.filter((b) => b.puedeEmpezar && b.inicio - ahora < 1000);
  const luego = pendientes.filter((b) => !tocan.includes(b));
  const proximo = Math.min(...activos.map((a) => a.paso.fin), ...luego.map((b) => b.inicio));
  const libre = !listo && tocan.length === 0 && activos.every((a) => a.paso.atencion === 'libre');

  function tocar(nueva: Sesion) {
    prepararSonido();
    setSinSonido(false);
    guardar(nueva);
  }

  return (
    <main className="cocina">
      <header className="cocina-cabeza">
        <p>
          Se sirve a las <b>{hora(servirEl)}</b>
        </p>
        <button
          type="button"
          className="texto"
          onClick={() => {
            if (confirm('¿Dejar de cocinar? Se borran los temporizadores.')) cancelar();
          }}
        >
          Salir
        </button>
      </header>

      {sinSonido && (
        <button
          type="button"
          className="suave ancho"
          onClick={() => {
            prepararSonido();
            setSinSonido(false);
          }}
        >
          Toca para activar el sonido
        </button>
      )}

      {listo && (
        <section className="tarjeta principal r-ninguno">
          <p className="etiqueta">
            <span className="recurso">Listo</span>
          </p>
          <h1>A servir</h1>
          {sesion.platos.map((p) => (
            <Ingredientes
              key={p.receta.id}
              porId={porId}
              items={ingredientesDelPaso(p.receta, p.porciones, null)}
            />
          ))}
          <button type="button" className="ancho" onClick={() => tocar(servir(sesion, ahora))}>
            Ya serví
          </button>
        </section>
      )}

      {tocan.map((b) => {
        const paso = b.pasos[0];
        if (!paso) return null;
        return (
          <section key={b.indice} className={`tarjeta principal r-${b.recurso}`}>
            <Etiqueta sesion={sesion} bloque={b} paso={paso} />
            <h1>Empieza ahora</h1>
            <DetallePaso sesion={sesion} bloque={b} paso={paso} porId={porId} />
            <button
              type="button"
              className="ancho"
              onClick={() => tocar(empezarBloque(sesion, b.indice, Date.now()))}
            >
              Empezar · {minutos(paso.fin - paso.inicio)} min
            </button>
          </section>
        );
      })}

      {libre && (
        <p className="libre">
          Tienes las manos libres. Lo siguiente es en <b>{cuenta(proximo - ahora)}</b>.
        </p>
      )}

      {activos.map(({ b, paso }, i) => {
        const siguiente = b.pasos[paso.indice + 1];
        const grande = i === 0 && tocan.length === 0 && paso.atencion !== 'libre';
        return (
          <section key={b.indice} className={`tarjeta r-${b.recurso} ${grande ? 'principal' : ''}`}>
            <Etiqueta sesion={sesion} bloque={b} paso={paso} />
            <p className="reloj" role="timer">
              {cuenta(paso.fin - ahora)}
            </p>
            <DetallePaso sesion={sesion} bloque={b} paso={paso} porId={porId} />
            <div className="botones">
              <button
                type="button"
                className="suave"
                onClick={() => tocar(alargarPaso(sesion, b.indice, Date.now()))}
              >
                +1 min
              </button>
              <button
                type="button"
                onClick={() => tocar(terminarPaso(sesion, b.indice, Date.now()))}
              >
                Listo
              </button>
            </div>
            {siguiente && (
              <p className="despues">
                Después{potencia(b, siguiente) ? ` (${potencia(b, siguiente)})` : ''}:{' '}
                {siguiente.texto}
              </p>
            )}
          </section>
        );
      })}

      {luego.length > 0 && (
        <section>
          <h2>Sigue</h2>
          <ul className="lista">
            {luego.map((b) => (
              <li key={b.indice} className={`siguiente r-${b.recurso}`}>
                <div>
                  <span className="recurso">{NOMBRE_RECURSO[b.recurso]}</span>{' '}
                  <span className="siguiente-hora">en {cuenta(b.inicio - ahora)}</span>
                  <p>{b.pasos[0]?.texto}</p>
                </div>
                {b.puedeEmpezar && (
                  <button
                    type="button"
                    className="suave"
                    onClick={() => tocar(empezarBloque(sesion, b.indice, Date.now()))}
                  >
                    Empezar ya
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <details>
        <summary>Todos los ingredientes</summary>
        {sesion.platos.map(({ receta, porciones }) => (
          <Ingredientes
            key={receta.id}
            porId={porId}
            items={receta.ingredientes.map((i) => ({
              ...i,
              g: (i.g / receta.porciones) * porciones,
            }))}
          />
        ))}
      </details>

      {!sincronizada && (
        <p className="nota">
          Sin conexión con tu servidor. Los temporizadores siguen aquí; deja la pantalla abierta.
        </p>
      )}

      {anterior && (
        <button type="button" className="suave deshacer" onClick={deshacer}>
          Deshacer
        </button>
      )}
    </main>
  );
}
