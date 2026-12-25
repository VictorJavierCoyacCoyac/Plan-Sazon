import { expect, test } from 'vitest';
import type { Receta } from '../src/compartido/esquemas.ts';
import { nutricionReceta } from '../src/motor/nutricion.ts';
import { validarReceta } from '../src/motor/validar.ts';
import { cargarDatos } from '../src/servidor/datos.ts';

const { datos } = cargarDatos();
const ingredientes = new Map(datos.ingredientes.map((i) => [i.id, i]));

function copia(id: string): Receta {
  const r = datos.recetas.find((x) => x.id === id);
  if (!r) throw new Error(`Falta ${id}`);
  return structuredClone(r);
}
const errores = (r: Receta) => validarReceta(r, ingredientes, datos.equipos).errores.join('\n');

test('las 15 recetas semilla entran sin errores', () => {
  const semillas = datos.recetas.filter((r) => r.origen === 'semilla');
  expect(semillas).toHaveLength(15);
  for (const r of semillas) expect(errores(r)).toBe('');
});

test('nutrición: suma por 100 g y reparte entre porciones', () => {
  const base = ingredientes.get('arroz_blanco');
  if (!base) throw new Error('Falta arroz');
  // Valores fijos: verificar con USDA no debe romper esta prueba.
  const fijos = new Map([
    [
      'a',
      {
        ...base,
        por_100g: { kcal: 200, proteina: 10, carbos: 20, grasa: 8, fibra: 1 },
        verificado: true,
      },
    ],
    [
      'b',
      {
        ...base,
        por_100g: { kcal: 884, proteina: 0, carbos: 0, grasa: 100, fibra: 0 },
        verificado: false,
      },
    ],
  ]);
  const r = copia('arroz-blanco-ajo');
  r.porciones = 2;
  r.ingredientes = [
    { id: 'a', g: 150, paso: null },
    { id: 'b', g: 10, paso: null },
  ];
  const n = nutricionReceta(r, fijos);
  expect(n.total.kcal).toBeCloseTo(388.4);
  expect(n.porPorcion.kcal).toBeCloseTo(194.2);
  expect(n.porPorcion.proteina).toBeCloseTo(7.5);
  expect(n.verificado).toBe(false);
});

test('bistec-mojo-ajo: 475 kcal y 44 g de proteína con los valores semilla', () => {
  const semilla: Record<string, [number, number]> = {
    bistec_res: [150, 21.5],
    ajo: [149, 6.4],
    aceite_canola: [884, 0],
    mantequilla: [717, 0.9],
    romero: [131, 3.3],
    jugo_limon: [25, 0.4],
    cilantro: [23, 2.1],
    sal: [0, 0],
    pimienta: [251, 10.4],
  };
  const conSemilla = new Map(
    datos.ingredientes.map((i) => {
      const v = semilla[i.id];
      return [i.id, v ? { ...i, por_100g: { ...i.por_100g, kcal: v[0], proteina: v[1] } } : i];
    }),
  );
  const { porPorcion } = nutricionReceta(copia('bistec-mojo-ajo'), conSemilla);
  expect(Math.round(porPorcion.kcal)).toBe(475);
  expect(Math.round(porPorcion.proteina)).toBe(44);
});

test('rechaza ácido en el hierro por más de 3 minutos', () => {
  const r = copia('bistec-mojo-ajo');
  for (const i of r.ingredientes) if (i.id === 'jugo_limon') i.paso = 'sellar_a';
  expect(errores(r)).toMatch(/ácido en el hierro/);
});

test('rechaza una cocción que no llega a temperatura segura', () => {
  const r = copia('pollo-costra-comino');
  for (const b of r.bloques) for (const p of b.pasos) delete p.temp_c;
  expect(errores(r)).toMatch(/pechuga_pollo necesita un paso con temp_c de 74/);
});

test('rechaza más carne de la que cabe si no hay tandas', () => {
  const r = copia('molida-coreana');
  for (const b of r.bloques) delete b.tanda;
  expect(errores(r)).toMatch(/300 g de proteína no caben/);
});

test('rechaza referencias rotas y dependencias en círculo', () => {
  const rota = copia('bistec-mojo-ajo');
  rota.ingredientes.push({ id: 'unicornio', g: 1, paso: 'volar' });
  expect(errores(rota)).toMatch(
    /no existe el ingrediente "unicornio"[\s\S]*no existe el paso "volar"/,
  );
  const circular = copia('bistec-mojo-ajo');
  circular.bloques[0]?.depende_de.push('sarten');
  expect(errores(circular)).toMatch(/en círculo/);
});
