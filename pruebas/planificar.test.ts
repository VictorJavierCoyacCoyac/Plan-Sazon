import { describe, expect, test } from 'vitest';
import type { Receta } from '../src/compartido/esquemas.ts';
import { type Plan, planificar } from '../src/motor/planificar.ts';
import { cargarDatos } from '../src/servidor/datos.ts';

const { datos } = cargarDatos();
const WATTS = datos.equipos.presupuesto_watts_simultaneo;

function receta(id: string): Receta {
  const r = datos.recetas.find((x) => x.id === id);
  if (!r) throw new Error(`Falta ${id}`);
  return r;
}
const plan = (...ids: string[]) =>
  planificar(
    ids.map((id) => ({ receta: receta(id), porciones: 1 })),
    WATTS,
  );

/** Revisa el plan minuto a minuto, sin confiar en lo que él mismo reporta. */
function revisar(p: Plan) {
  for (let m = 0; m < p.totalMin; m++) {
    const activos = p.bloques.flatMap((b) =>
      b.pasos.filter((s) => s.inicio <= m && m < s.fin).map((s) => ({ ...s, recurso: b.recurso })),
    );
    expect(activos.filter((s) => s.atencion === 'manos').length).toBeLessThanOrEqual(1);
    expect(activos.reduce((w, s) => w + s.watts, 0)).toBeLessThanOrEqual(WATTS);
    for (const equipo of ['sarten', 'arrocera'])
      expect(activos.filter((s) => s.recurso === equipo).length).toBeLessThanOrEqual(1);
  }
  for (const b of p.bloques) {
    expect(b.pasos[0]?.inicio).toBe(b.inicio);
    expect(b.pasos.at(-1)?.fin).toBe(b.fin);
    b.pasos.slice(1).forEach((s, i) => {
      expect(s.inicio).toBe(b.pasos[i]?.fin);
    });
    for (const previo of receta(b.recetaId).bloques.find((x) => x.id === b.bloqueId)?.depende_de ??
      []) {
      const antes = p.bloques.find((x) => x.recetaId === b.recetaId && x.bloqueId === previo);
      expect(antes?.fin).toBeLessThanOrEqual(b.inicio);
    }
  }
}

describe('combinaciones de PLAN.md 4.4', () => {
  test.each([
    [['bistec-mojo-ajo', 'arroz-blanco-ajo'], 35, 55, 1100],
    [['pollo-costra-comino', 'arroz-lentejas-cebolla'], 45, 70, 1100],
    [['tortitas-atun-avena', 'pasta-espinaca-parmesano'], 30, 42, 1100],
    [['bistec-mojo-ajo', 'pasta-espinaca-parmesano'], 27, 41, 1400],
    [['huevos-rotos-papa'], 37, 37, 600],
    [['estofado-res-papa'], 92, 92, 900],
    [['omelette-souffle-arroz'], 33, 49, 1100],
    [['tamagoyaki-arroz'], 33, 49, 1100],
  ])('%j: %i min, %i en secuencia, %i W', (ids, total, secuencia, pico) => {
    const p = plan(...ids);
    expect([p.totalMin, p.secuenciaMin, p.picoWatts]).toEqual([total, secuencia, pico]);
    expect(p.advertencias).toEqual([]);
    revisar(p);
  });

  test('bistec con arroz sigue la línea de tiempo del plan', () => {
    const pasos = plan('bistec-mojo-ajo', 'arroz-blanco-ajo').bloques.flatMap((b) => b.pasos);
    const inicio = Object.fromEntries(pasos.map((s) => [s.id, s.inicio]));
    expect(inicio).toMatchObject({
      cargar: 0,
      cocer: 3,
      secar_picar: 15,
      precalentar_1: 21,
      precalentar_2: 23,
      sellar_a: 25,
      reposar: 25,
      sellar_b: 28,
      mojo: 30,
      reposo: 32,
    });
  });
});

test('ninguna pareja posible rompe las reglas', () => {
  const otros = datos.recetas.filter((r) => r.rol === 'complemento');
  for (const f of datos.recetas.filter((r) => r.rol === 'fuerte'))
    for (const c of otros)
      for (let n = 1; n <= Math.min(f.porciones_max, c.porciones_max); n++)
        revisar(
          planificar(
            [
              { receta: f, porciones: n },
              { receta: c, porciones: n },
            ],
            WATTS,
          ),
        );
});

test('con dos porciones la sartén repite la cocción sin volver a precalentar', () => {
  const p = planificar([{ receta: receta('molida-coreana'), porciones: 2 }], WATTS);
  const sarten = p.bloques.find((b) => b.recurso === 'sarten');
  expect(sarten?.pasos.map((s) => [s.id, s.tanda])).toEqual([
    ['precalentar_1', null],
    ['precalentar_2', null],
    ['dorar', 1],
    ['col', 1],
    ['salsa', 1],
    ['dorar', 2],
    ['col', 2],
    ['salsa', 2],
  ]);
  expect(p.totalMin).toBe(28);
});

test('advierte cuando un bloque espera más de lo que aguanta', () => {
  // Dos platos de sartén: uno tiene que esperar al otro.
  const p = plan('huevos-turcos', 'okonomiyaki-col');
  expect(p.advertencias.length).toBeGreaterThan(0);
  revisar(p);
});

test('rechaza porciones de más y pasos que rebasan la corriente', () => {
  const bistec = receta('bistec-mojo-ajo');
  expect(() => planificar([{ receta: bistec, porciones: 2 }], WATTS)).toThrow(RangeError);
  expect(() => planificar([{ receta: bistec, porciones: 1 }], 800)).toThrow(/900 W/);
});

test('mismo pedido, mismo plan', () => {
  expect(plan('bistec-mojo-ajo', 'arroz-blanco-ajo')).toEqual(
    plan('bistec-mojo-ajo', 'arroz-blanco-ajo'),
  );
});
