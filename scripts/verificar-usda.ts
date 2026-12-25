/**
 * npm run verificar-usda                        compara todos los pendientes; no guarda nada
 * npm run verificar-usda -- huevo papa          solo esos
 * npm run verificar-usda -- huevo --buscar "Egg, whole, raw"
 * npm run verificar-usda -- --aprobar huevo=171287 papa=170026
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { esquemaIngrediente, type Ingrediente } from '../src/compartido/esquemas.ts';
import { CARPETA_DATOS } from '../src/servidor/datos.ts';
import { type AlimentoUsda, nutrientesUsda } from './usda.ts';

const API = 'https://api.nal.usda.gov/fdc/v1';
const RUTA = join(CARPETA_DATOS, 'ingredientes.json');
const llave = process.env.USDA_API_KEY;

async function pedir<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(`${API}${ruta}`, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { 'X-Api-Key': llave ?? '', 'Content-Type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (r.status === 429)
    throw new Error('USDA: se acabaron las solicitudes por ahora. Intenta en una hora.');
  if (r.status === 403) throw new Error('USDA: la llave no es válida.');
  if (!r.ok) throw new Error(`USDA respondió ${r.status}`);
  return (await r.json()) as T;
}

function resumen(n: Ingrediente['por_100g']) {
  return `${n.kcal} kcal · P ${n.proteina} · C ${n.carbos} · G ${n.grasa} · F ${n.fibra}`;
}

async function comparar(i: Ingrediente, texto: string) {
  const { foods } = await pedir<{ foods: AlimentoUsda[] }>('/foods/search', {
    // El buscador responde 400 con signos como / o %.
    query: texto.replace(/[^\p{L}\p{N}\s,.-]/gu, ' '),
    dataType: ['Foundation', 'SR Legacy'],
    pageSize: 5,
  });
  console.log(`\n${i.id}  (${i.nombre})\n  actual   ${resumen(i.por_100g)}`);
  let vistos = 0;
  for (const f of foods) {
    const n = nutrientesUsda(f);
    if (!n) continue;
    const dif = n.kcal - i.por_100g.kcal;
    console.log(
      `  ${String(f.fdcId).padEnd(8)} ${resumen(n)}  [${dif > 0 ? '+' : ''}${dif} kcal]\n           ${f.description} (${f.dataType})`,
    );
    if (++vistos === 3) break;
  }
  if (!vistos)
    console.log('  Sin candidatos con datos completos. Prueba con --buscar "texto en inglés"');
}

async function aprobar(ingredientes: Ingrediente[], pares: string[]) {
  for (const par of pares) {
    const [id, fdc] = par.split('=');
    const i = ingredientes.find((x) => x.id === id);
    if (!i || !/^\d+$/.test(fdc ?? ''))
      throw new Error(`No entiendo "${par}". Usa ingrediente=fdcId`);
    const alimento = await pedir<AlimentoUsda>(`/food/${fdc}`);
    const n = nutrientesUsda(alimento);
    if (!n) throw new Error(`${par}: USDA no trae todos los valores`);
    console.log(
      `${i.id}: ${alimento.description}\n  antes  ${resumen(i.por_100g)}\n  ahora  ${resumen(n)}`,
    );
    Object.assign(i, { por_100g: n, fuente: 'usda', fdc_id: Number(fdc), verificado: true });
  }
  // Se escribe al final: si algo falla, el archivo queda como estaba.
  z.array(esquemaIngrediente).parse(ingredientes);
  writeFileSync(RUTA, `${JSON.stringify(ingredientes, null, 1)}\n`);
}

async function principal() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { aprobar: { type: 'boolean' }, buscar: { type: 'string' } },
  });
  if (!llave)
    throw new Error(
      'Falta USDA_API_KEY en .env. Es gratis: https://fdc.nal.usda.gov/api-key-signup',
    );
  // Se usa el objeto original, no el de Zod, para conservar el orden de los campos en Git.
  const ingredientes: Ingrediente[] = JSON.parse(readFileSync(RUTA, 'utf8'));
  z.array(esquemaIngrediente).parse(ingredientes);
  if (values.aprobar) return aprobar(ingredientes, positionals);

  const busquedas = z
    .record(z.string(), z.string().nullable())
    .parse(JSON.parse(readFileSync(join(CARPETA_DATOS, 'usda.json'), 'utf8')));
  for (const id of positionals)
    if (!ingredientes.some((i) => i.id === id)) throw new Error(`No existe el ingrediente "${id}"`);
  const elegidos = positionals.length
    ? ingredientes.filter((i) => positionals.includes(i.id))
    : ingredientes.filter((i) => !i.verificado);
  for (const i of elegidos) {
    const texto = values.buscar ?? busquedas[i.id];
    if (texto) {
      try {
        await comparar(i, texto);
      } catch (error) {
        console.error(`\n${i.id}: ${error instanceof Error ? error.message : error}`);
        process.exitCode = 1;
      }
    } else if (i.control !== 'infinito')
      console.log(
        `\n${i.id}: sin equivalente claro en USDA. Usa la etiqueta del producto o --buscar.`,
      );
  }
  console.log('\nNo se guardó nada. Para aprobar: npm run verificar-usda -- --aprobar id=fdcId …');
}

principal().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
