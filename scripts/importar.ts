import { RUTA_DB, RUTA_PERFIL } from '../src/servidor/config.ts';
import { cargarDatos } from '../src/servidor/datos.ts';
import { abrirBase } from '../src/servidor/db/abrir.ts';
import { importarTodo } from '../src/servidor/importar.ts';

const { datos } = cargarDatos();
const base = abrirBase(RUTA_DB);
console.log(importarTodo(base, datos, RUTA_PERFIL));
base.sqlite.close();
