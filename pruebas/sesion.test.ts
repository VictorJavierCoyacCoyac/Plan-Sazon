import { describe, expect, test } from 'vitest';
import { esquemaSesion, type Receta, type Sesion } from '../src/compartido/esquemas.ts';
import { planificar } from '../src/motor/planificar.ts';
import {
  alargarPaso,
  avisosDe,
  crearSesion,
  empezarBloque,
  ingredientesDelPaso,
  pasoActual,
  proyectar,
  servir,
  terminarPaso,
} from '../src/motor/sesion.ts';
import { cargarDatos } from '../src/servidor/datos.ts';

const { datos } = cargarDatos();
const WATTS = datos.equipos.presupuesto_watts_simultaneo;
const T0 = Date.UTC(2026, 11, 26, 20, 0, 0);
const min = (m: number) => T0 + m * 60_000;

function receta(id: string): Receta {
  const r = datos.recetas.find((x) => x.id === id);
  if (!r) throw new Error(`Falta ${id}`);
  return r;
}
const nueva = (...ids: string[]) =>
  crearSesion(
    '7f9c2d1e-4b6a-4c3d-8e5f-0a1b2c3d4e5f',
    ids.map((id) => ({ receta: receta(id), porciones: 1 })),
    WATTS,
    T0,
  );
const bloque = (s: Sesion, ahora: number, id: string) => {
  const b = proyectar(s, ahora).bloques.find((x) => x.bloqueId === id);
  if (!b) throw new Error(`Falta ${id}`);
  return b;
};
const enMin = (ms: number) => (ms - T0) / 60_000;

/** Revisa cada medio minuto que nada rebase manos, watts ni equipo. */
function sinChoques(s: Sesion, ahora: number) {
  const { bloques, servirEl } = proyectar(s, ahora);
  for (let t = T0; t < servirEl; t += 30_000) {
    const activos = bloques.flatMap((b) =>
      b.pasos.filter((p) => p.inicio <= t && t < p.fin).map((p) => ({ ...p, r: b.recurso })),
    );
    expect(activos.filter((p) => p.atencion === 'manos').length).toBeLessThanOrEqual(1);
    expect(activos.reduce((w, p) => w + p.watts, 0)).toBeLessThanOrEqual(WATTS);
    expect(activos.filter((p) => p.r === 'sarten').length).toBeLessThanOrEqual(1);
  }
}

test('al empezar, la sesión tarda lo mismo que el plan en todas las recetas y parejas', () => {
  const grupos = datos.recetas.map((r) => [r.id]);
  for (const f of datos.recetas.filter((r) => r.rol === 'fuerte'))
    for (const c of datos.recetas.filter((r) => r.rol === 'complemento')) grupos.push([f.id, c.id]);
  for (const ids of grupos) {
    const s = nueva(...ids);
    expect(esquemaSesion.safeParse(s).success).toBe(true);
    const plan = planificar(
      ids.map((id) => ({ receta: receta(id), porciones: 1 })),
      WATTS,
    );
    expect([ids, enMin(proyectar(s, T0).servirEl)]).toEqual([ids, plan.totalMin]);
    sinChoques(s, T0);
  }
});

describe('bistec con arroz', () => {
  const arrancada = empezarBloque(nueva('bistec-mojo-ajo', 'arroz-blanco-ajo'), 2, T0);

  test('empezar la arrocera deja la carne para el minuto 15', () => {
    expect(bloque(arrancada, min(1), 'arrocera').estado).toBe('activo');
    expect(enMin(bloque(arrancada, min(1), 'prep').inicio)).toBe(15);
    expect(enMin(proyectar(arrancada, min(1)).servirEl)).toBe(35);
  });

  test('"+1 min" en el arroz recorre lo que no ha empezado', () => {
    const s = alargarPaso(arrancada, 2, min(1));
    expect(enMin(proyectar(s, min(1)).servirEl)).toBe(36);
    expect(enMin(bloque(s, min(1), 'prep').inicio)).toBe(16);
    sinChoques(s, min(1));
  });

  test('"Listo" antes de tiempo adelanta todo', () => {
    const s = terminarPaso(arrancada, 2, min(2));
    expect(enMin(bloque(s, min(2), 'arrocera').fin)).toBe(34);
    expect(enMin(bloque(s, min(2), 'prep').inicio)).toBe(14);
  });

  test('si no empiezas a tiempo, la hora de servir se atrasa contigo', () => {
    expect(enMin(proyectar(arrancada, min(20)).servirEl)).toBe(40);
  });

  test('atrasarte unos segundos mantiene el paso en "ahora"', () => {
    for (let atraso = 0; atraso <= 60; atraso++) {
      const ahora = min(15) + atraso * 1000 + 250;
      expect(bloque(arrancada, ahora, 'prep').inicio - ahora).toBeLessThan(1000);
      expect(proyectar(arrancada, ahora).servirEl - ahora).toBeLessThan(20 * 60_000 + 1000);
    }
  });

  test('una sartén encendida no se mueve ni se parte', () => {
    let s = empezarBloque(arrancada, 0, min(15));
    s = empezarBloque(s, 1, min(21));
    const antes = bloque(s, min(26), 'sarten');
    // Alargar el arroz con la carne al fuego no toca la sartén.
    s = alargarPaso(s, 2, min(26));
    expect(bloque(s, min(26), 'sarten')).toEqual(antes);
    // Alargar el sellado recorre lo que sigue, sin huecos.
    s = alargarPaso(s, 1, min(26));
    const { pasos } = bloque(s, min(26), 'sarten');
    expect(enMin(pasos.at(-1)?.fin ?? 0)).toBe(36);
    pasos.slice(1).forEach((p, i) => {
      expect(p.inicio).toBe(pasos[i]?.fin);
    });
  });

  test('no deja empezar la sartén antes de terminar de preparar', () => {
    expect(bloque(arrancada, min(1), 'sarten').puedeEmpezar).toBe(false);
    expect(bloque(arrancada, min(1), 'prep').puedeEmpezar).toBe(true);
    const s = empezarBloque(arrancada, 0, min(1));
    expect(bloque(s, min(8), 'sarten').puedeEmpezar).toBe(true);
  });

  test('paso actual y fin', () => {
    expect(pasoActual(bloque(arrancada, min(4), 'arrocera'), min(4))?.id).toBe('cocer');
    let s = empezarBloque(arrancada, 0, min(15));
    s = empezarBloque(s, 1, min(21));
    expect(proyectar(s, min(34)).listo).toBe(false);
    expect(proyectar(s, min(35)).listo).toBe(true);
  });
});

test('las fracciones de segundo no retrasan el siguiente bloque', () => {
  const pedidos = ['bistec-mojo-ajo', 'arroz-blanco-ajo'].map((id) => ({
    receta: receta(id),
    porciones: 1,
  }));
  for (const f of [1, 137, 500, 333, 999]) {
    const inicial = crearSesion('7f9c2d1e-4b6a-4c3d-8e5f-0a1b2c3d4e5f', pedidos, WATTS, T0 + f);
    for (const espera of [0, 7, 641, 12_345]) {
      const ahora = T0 + f + espera;
      const primero = proyectar(inicial, ahora).bloques[0];
      expect(primero?.bloqueId).toBe('arrocera');
      expect((primero?.inicio ?? 0) - ahora).toBeLessThan(1000);
      const s = empezarBloque(inicial, 2, ahora);
      expect(proyectar(s, ahora + 777).servirEl).toBe(
        Math.floor(ahora / 1000) * 1000 + 35 * 60_000,
      );
    }
  }
});

test('avisos: pasos que terminan, bloques por empezar y lavar la sartén', () => {
  let s = empezarBloque(nueva('bistec-mojo-ajo', 'arroz-blanco-ajo'), 2, T0);
  const avisos = avisosDe(s, min(1));
  expect(avisos.map((a) => [a.id, enMin(a.hora)])).toEqual([
    ['fin-2-0', 3],
    ['inicio-0', 15],
    ['inicio-1', 21],
    ['fin-2-1', 25],
  ]);
  s = empezarBloque(empezarBloque(s, 0, min(15)), 1, min(21));
  expect(avisosDe(s, min(33)).map((a) => a.id)).toEqual(['servir']);
  const servida = avisosDe(servir(s, min(35)), min(35));
  expect(servida.map((a) => [a.id, enMin(a.hora)])).toEqual([['lavar', 45]]);
});

test('gramos por paso: escala con porciones y reparte por tanda', () => {
  const molida = receta('molida-coreana');
  const carne = (porciones: number, tanda: number | null) =>
    ingredientesDelPaso(molida, porciones, { id: 'dorar', tanda }).find((i) => i.id === 'molida_90')
      ?.g;
  expect(carne(1, null)).toBe(150);
  expect(carne(2, 1)).toBe(150);
  expect(carne(2, 2)).toBe(150);
  expect(ingredientesDelPaso(molida, 2, null).find((i) => i.id === 'aceite_ajonjoli')?.g).toBe(8);
});

test('el agua del tamagoyaki sale separada', () => {
  const r = receta('tamagoyaki-arroz');
  const agua = (id: string) =>
    ingredientesDelPaso(r, 1, { id, tanda: null }).find((i) => i.id === 'agua')?.g;
  expect([agua('cargar'), agua('capas')]).toEqual([90, 25]);
});
