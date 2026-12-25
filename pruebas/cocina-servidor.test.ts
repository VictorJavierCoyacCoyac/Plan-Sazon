import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Sesion } from '../src/compartido/esquemas.ts';
import { alargarPaso, crearSesion, empezarBloque, servir } from '../src/motor/sesion.ts';
import { crearApp } from '../src/servidor/app.ts';
import { Avisador, guardarSesion } from '../src/servidor/avisador.ts';
import { cargarDatos } from '../src/servidor/datos.ts';
import { abrirBase, type Base } from '../src/servidor/db/abrir.ts';
import { historial, sesiones } from '../src/servidor/db/esquema.ts';
import { importarDatos } from '../src/servidor/importar.ts';
import { llavesPush } from '../src/servidor/push.ts';

const { datos } = cargarDatos();
const T0 = Date.UTC(2026, 11, 26, 20, 0, 0);
const min = (m: number) => T0 + m * 60_000;

let carpeta: string;
let base: Base;
let mandados: string[];
let avisador: Avisador;
let app: ReturnType<typeof crearApp>;

const enviar = async (a: { id: string }) => {
  mandados.push(a.id);
  return 1;
};
const pedir = (metodo: string, ruta: string, cuerpo: unknown) =>
  app.request(`/api${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });

function nueva(id = '7f9c2d1e-4b6a-4c3d-8e5f-0a1b2c3d4e5f', ahora = T0): Sesion {
  const pedidos = ['bistec-mojo-ajo', 'arroz-blanco-ajo'].flatMap((r) => {
    const receta = datos.recetas.find((x) => x.id === r);
    return receta ? [{ receta, porciones: 1 }] : [];
  });
  return empezarBloque(crearSesion(id, pedidos, 1440, ahora), 2, ahora);
}

beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ['Date'] });
  carpeta = mkdtempSync(join(tmpdir(), 'sazon-'));
  base = abrirBase(join(carpeta, 'sazon.db'));
  importarDatos(base, datos);
  mandados = [];
  avisador = new Avisador(enviar);
  app = crearApp(base, avisador, enviar);
});
afterEach(() => {
  vi.useRealTimers();
  base.sqlite.close();
  rmSync(carpeta, { recursive: true, force: true });
});

test('el recetario devuelve lo mismo que datos/', async () => {
  const r = await (await app.request('/api/recetario')).json();
  expect(r.recetas).toHaveLength(datos.recetas.length);
  expect(r.ingredientes).toEqual(expect.arrayContaining(datos.ingredientes));
  expect(r.presupuestoWatts).toBe(1440);
});

test('avisa una vez por evento, y solo si no estás viendo la app', async () => {
  avisador.seguir(nueva(), T0);
  await avisador.revisar(min(2));
  expect(mandados).toEqual([]);
  await avisador.revisar(min(3));
  await avisador.revisar(min(3) + 1000);
  expect(mandados).toEqual(['fin-2-0']);
  avisador.vista(true, min(15) - 5000);
  await avisador.revisar(min(15));
  expect(mandados).toEqual(['fin-2-0']);
  await avisador.revisar(min(25));
  expect(mandados).toEqual(['fin-2-0', 'fin-2-1']);
});

test('un bloque atrasado no repite su aviso con cada cambio', async () => {
  const s = nueva();
  avisador.seguir(s, T0);
  await avisador.revisar(min(15));
  expect(mandados).toContain('inicio-0');
  mandados = [];
  avisador.seguir(alargarPaso(s, 2, min(16)), min(16));
  await avisador.revisar(min(16) + 1000);
  expect(mandados).toEqual([]);
});

test('retoma la comida tras un reinicio, sin mandar lo viejo', async () => {
  guardarSesion(base, nueva());
  const otro = new Avisador(enviar);
  otro.retomar(base, min(10));
  await otro.revisar(min(15));
  expect(mandados).toEqual(['inicio-0']);
});

test('una revisión atrasada no pisa a la nueva', async () => {
  const vieja = nueva();
  const reciente = alargarPaso(vieja, 2, T0 + 1000);
  expect((await pedir('PUT', '/sesiones', reciente)).status).toBe(200);
  const r = await pedir('PUT', '/sesiones', vieja);
  expect(await r.json()).toEqual({ revision: reciente.revision });
  expect(base.db.select().from(sesiones).get()?.revision).toBe(reciente.revision);
});

test('calificar guarda un registro por receta, con minutos reales', async () => {
  let s = alargarPaso(nueva(), 2, T0 + 1000);
  s = empezarBloque(empezarBloque(s, 0, min(16)), 1, min(22));
  await pedir('PUT', '/sesiones', servir(s, min(36)));
  const calificar = (calificacion: number) =>
    pedir('POST', '/sesiones/calificar', { sesionId: s.id, calificacion, nota: '' });
  expect((await calificar(4)).status).toBe(200);
  await calificar(5);
  const filas = base.db.select().from(historial).all();
  expect(filas.map((f) => [f.recetaId, f.calificacion])).toEqual([
    ['bistec-mojo-ajo', 5],
    ['arroz-blanco-ajo', 5],
  ]);
  expect(filas[1]?.minutosReales).toMatchObject({ cargar: [4], cocer: [22] });
  const r = await (await app.request('/api/recetario')).json();
  expect(r.probadas.sort()).toEqual(['arroz-blanco-ajo', 'bistec-mojo-ajo']);
});

test('rechaza datos mal formados y peticiones que no son JSON', async () => {
  expect((await pedir('PUT', '/sesiones', { hola: 1 })).status).toBe(400);
  const rota = nueva();
  rota.bloques.pop();
  expect((await pedir('PUT', '/sesiones', rota)).status).toBe(400);
  expect((await app.request('/api/push/probar', { method: 'POST' })).status).toBe(415);
  const http = { endpoint: 'http://127.0.0.1/x', keys: { p256dh: 'a', auth: 'b' } };
  expect((await pedir('POST', '/push/suscribir', http)).status).toBe(400);
});

test('las llaves de push se crean una vez y la privada no sale', async () => {
  const llaves = llavesPush(base);
  expect(llavesPush(base)).toEqual(llaves);
  expect(await (await app.request('/api/push/llave')).json()).toEqual({ llave: llaves.publicKey });
});
