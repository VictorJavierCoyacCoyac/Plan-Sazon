import { dirname, join } from 'node:path';

export const RUTA_DB = process.env.RUTA_DB ?? './data/sazon.db';
export const RUTA_RESPALDOS = join(dirname(RUTA_DB), 'respaldos');
export const PUERTO = Number(process.env.PUERTO ?? 3080);
/** En el contenedor es 0.0.0.0; el puerto solo se publica en 127.0.0.1 del servidor. */
export const ANFITRION = process.env.ANFITRION ?? '127.0.0.1';
export const RUTA_PERFIL = join(dirname(RUTA_DB), 'perfil.json');
