import { useMemo, useState } from 'react';
import { combinaSabor } from '../../motor/combinar.ts';
import { llevaYemaSuave } from '../../motor/consejos.ts';
import { nutricionReceta } from '../../motor/nutricion.ts';
import { planificar } from '../../motor/planificar.ts';
import { crearSesion } from '../../motor/sesion.ts';
import { Avisos } from '../componentes/Avisos.tsx';
import { Ingredientes } from '../componentes/Ingredientes.tsx';
import { LineaTiempo } from '../componentes/LineaTiempo.tsx';
import { Vacio } from '../componentes/Vacio.tsx';
import { cambiarComida, resolver, useComida } from '../estado/comida.ts';
import type { Cocina } from '../estado/recetario.ts';
import { irA } from '../estado/ruta.ts';
import { guardar } from '../estado/sesion.ts';
import { prepararSonido } from '../estado/sonido.ts';

const CLAVE_YEMA = 'sazon.nota-yema';

export function Armar({ cocina, hayComida }: { cocina: Cocina; hayComida: boolean }) {
  const comida = resolver(cocina, useComida());
  if (!comida)
    return (
      <Vacio
        titulo="Arma tu comida"
        texto="Elige una receta para ver con qué combina y cuánto tarda."
        boton="Ver el recetario"
        destino="recetas"
      />
    );
  return <Comida key={comida.receta.id} cocina={cocina} comida={comida} hayComida={hayComida} />;
}

function Comida({
  cocina,
  comida,
  hayComida,
}: {
  cocina: Cocina;
  comida: NonNullable<ReturnType<typeof resolver>>;
  hayComida: boolean;
}) {
  const { receta, platos, maximo, porciones, pedidos, plan } = comida;
  const companera = comida.companera?.id ?? null;
  const [todas, setTodas] = useState(false);
  const [yemaVista, setYemaVista] = useState(() => localStorage.getItem(CLAVE_YEMA) === '1');

  const opciones = useMemo(() => {
    if (receta.rol !== 'fuerte') return [];
    return cocina.recetas
      .filter((r) => r.rol === 'complemento')
      .map((r) => ({
        receta: r,
        combina: combinaSabor(receta, r),
        kcal: nutricionReceta(r, cocina.porId).porPorcion.kcal,
        plan: planificar(
          [
            { receta, porciones: 1 },
            { receta: r, porciones: 1 },
          ],
          cocina.presupuestoWatts,
        ),
      }))
      .filter((o) => o.plan.advertencias.length === 0)
      .sort((a, b) => Number(b.combina) - Number(a.combina));
  }, [cocina, receta]);

  const hayCombinadas = opciones.some((o) => o.combina);
  const visibles =
    todas || !hayCombinadas
      ? opciones
      : opciones.filter((o) => o.combina || o.receta.id === companera);

  const nutricion = platos.map((p) => nutricionReceta(p, cocina.porId));
  const suma = (k: 'kcal' | 'proteina') =>
    Math.round(nutricion.reduce((s, n) => s + n.porPorcion[k], 0));
  const utensilios = [...new Set(platos.flatMap((p) => p.requiere))].map(
    (id) => cocina.utensilios.find((u) => u.id === id)?.nombre ?? id,
  );
  const antes = platos.flatMap((p) => p.anticipacion);

  function empezar() {
    prepararSonido();
    guardar(crearSesion(crypto.randomUUID(), pedidos, cocina.presupuestoWatts, Date.now()));
    irA('cocina');
  }

  return (
    <main className="con-pie">
      <button type="button" className="volver" onClick={() => irA('recetas')}>
        ‹ Recetas
      </button>
      <h1>{receta.nombre}</h1>
      <p className="resumen">
        <b>{plan.totalMin} min</b>
        <span>{suma('kcal')} kcal</span>
        <span>{suma('proteina')} g de proteína</span>
        {nutricion.some((n) => !n.verificado) && <span>valores estimados</span>}
      </p>

      {opciones.length > 0 && (
        <section>
          <h2>Mientras tanto, en tu arrocera</h2>
          <div className="opciones">
            {[null, ...visibles].map((o) => (
              <label key={o?.receta.id ?? 'nada'} className="opcion">
                <input
                  type="radio"
                  name="companera"
                  checked={companera === (o?.receta.id ?? null)}
                  onChange={() => cambiarComida({ companeraId: o?.receta.id ?? null })}
                />
                <span>
                  {o ? o.receta.nombre : 'Nada'}
                  {o && (
                    <small>
                      {o.plan.totalMin} min en total · +{Math.round(o.kcal)} kcal
                      {o.combina ? ' · combina bien' : ''}
                    </small>
                  )}
                </span>
              </label>
            ))}
          </div>
          {visibles.length < opciones.length && (
            <button type="button" className="texto" onClick={() => setTodas(true)}>
              Ver otras {opciones.length - visibles.length}
            </button>
          )}
        </section>
      )}

      {maximo > 1 && (
        <fieldset className="filtros">
          <legend>Porciones</legend>
          {Array.from({ length: maximo }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={porciones === n}
              onClick={() => cambiarComida({ porciones: n })}
            >
              {n}
            </button>
          ))}
        </fieldset>
      )}

      <section>
        <h2>Cómo se acomoda</h2>
        <LineaTiempo plan={plan} />
        {plan.secuenciaMin > plan.totalMin && (
          <p className="nota">Una cosa después de otra serían {plan.secuenciaMin} min.</p>
        )}
      </section>

      {llevaYemaSuave(receta) && !yemaVista && (
        <section className="aviso">
          <p>
            La guía oficial pide cocer yema y clara hasta que estén firmes. Aquí la yema puede
            quedar suave: déjala más tiempo si prefieres.
          </p>
          <button
            type="button"
            className="suave"
            onClick={() => {
              localStorage.setItem(CLAVE_YEMA, '1');
              setYemaVista(true);
            }}
          >
            Entendido
          </button>
        </section>
      )}

      {(antes.length > 0 || utensilios.length > 0) && (
        <section>
          <h2>Antes de empezar</h2>
          <ul className="puntos">
            {antes.map((a) => (
              <li key={a.texto}>
                {a.texto}
                {a.opcional && ' (Opcional)'}
              </li>
            ))}
            {utensilios.length > 0 && <li>Necesitas: {utensilios.join(', ').toLowerCase()}.</li>}
          </ul>
        </section>
      )}

      {platos.map((p) => (
        <section key={p.id}>
          <h2>{platos.length > 1 ? p.nombre : 'Ingredientes'}</h2>
          <Ingredientes
            porId={cocina.porId}
            items={p.ingredientes.map((i) => ({ ...i, g: (i.g / p.porciones) * porciones }))}
          />
        </section>
      ))}

      <Avisos />

      <div className="pie">
        {hayComida ? (
          <button type="button" onClick={() => irA('cocina')}>
            Volver a tu comida en curso
          </button>
        ) : (
          <button type="button" onClick={empezar}>
            Empezar a cocinar
          </button>
        )}
      </div>
    </main>
  );
}
