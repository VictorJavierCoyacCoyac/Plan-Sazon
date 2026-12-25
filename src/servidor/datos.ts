import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  type Datos,
  esquemaEquipos,
  esquemaIngrediente,
  esquemaReceta,
  esquemaReglas,
} from '../compartido/esquemas.ts';
import { validarDatos } from '../motor/validar.ts';

export const CARPETA_DATOS = fileURLToPath(new URL('../../datos', import.meta.url));

export class ErrorDeDatos extends Error {
  readonly errores: string[];
  constructor(errores: string[]) {
    super(`Hay ${errores.length} errores en datos/:\n- ${errores.join('\n- ')}`);
    this.errores = errores;
  }
}

/** Lee y valida todo datos/. Junta todos los errores antes de fallar. */
export function cargarDatos(carpeta = CARPETA_DATOS): { datos: Datos; avisos: string[] } {
  const errores: string[] = [];

  function leer<T>(ruta: string, esquema: z.ZodType<T>): T | undefined {
    try {
      const r = esquema.safeParse(JSON.parse(readFileSync(join(carpeta, ruta), 'utf8')));
      if (r.success) return r.data;
      for (const i of r.error.issues) errores.push(`${ruta} ${i.path.join('.')}: ${i.message}`);
    } catch (error) {
      errores.push(`${ruta}: ${error instanceof Error ? error.message : error}`);
    }
    return undefined;
  }

  const ingredientes = leer('ingredientes.json', z.array(esquemaIngrediente));
  const equipos = leer('equipos.json', esquemaEquipos);
  const reglas = leer('reglas.json', esquemaReglas);
  const recetas = readdirSync(join(carpeta, 'recetas'))
    .filter((n) => n.endsWith('.json'))
    .sort()
    .flatMap((n) => {
      const receta = leer(`recetas/${n}`, esquemaReceta);
      if (receta && receta.id !== basename(n, '.json'))
        errores.push(`recetas/${n}: el id es "${receta.id}" y debe coincidir con el archivo`);
      return receta ?? [];
    });

  if (errores.length || !ingredientes || !equipos || !reglas) throw new ErrorDeDatos(errores);
  const datos = { ingredientes, equipos, reglas, recetas };
  const hallazgos = validarDatos(datos);
  if (hallazgos.errores.length) throw new ErrorDeDatos(hallazgos.errores);
  return { datos, avisos: hallazgos.avisos };
}
