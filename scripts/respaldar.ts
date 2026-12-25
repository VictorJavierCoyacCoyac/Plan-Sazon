import Database from 'better-sqlite3';
import { RUTA_DB, RUTA_RESPALDOS } from '../src/servidor/config.ts';
import { fechaLocal, respaldar } from '../src/servidor/respaldo.ts';

const sqlite = new Database(RUTA_DB, { fileMustExist: true });
const { destino, creado } = respaldar(sqlite, RUTA_RESPALDOS, fechaLocal(new Date()));
sqlite.close();
console.log(creado ? `Respaldo creado: ${destino}` : `Ya existía el de hoy: ${destino}`);
