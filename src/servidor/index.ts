import { serve } from '@hono/node-server';
import { crearApp } from './app.ts';
import { Avisador } from './avisador.ts';
import { ANFITRION, PUERTO, RUTA_DB, RUTA_PERFIL, RUTA_RESPALDOS } from './config.ts';
import { cargarDatos } from './datos.ts';
import { abrirBase } from './db/abrir.ts';
import { importarTodo } from './importar.ts';
import { crearEnviar } from './push.ts';
import { fechaLocal, respaldar } from './respaldo.ts';

const base = abrirBase(RUTA_DB);

function respaldoDelDia() {
  try {
    const { destino, creado } = respaldar(base.sqlite, RUTA_RESPALDOS, fechaLocal(new Date()));
    if (creado) console.log(`Respaldo creado: ${destino}`);
  } catch (error) {
    console.error('No se pudo respaldar', error);
  }
}
respaldoDelDia();

// Después del respaldo. Si datos/ trae un error, la app sigue con lo que ya tenía.
try {
  console.log(importarTodo(base, cargarDatos().datos, RUTA_PERFIL));
} catch (error) {
  console.error('No se importaron los datos', error);
}

setInterval(respaldoDelDia, 60 * 60 * 1000).unref();

const enviar = crearEnviar(base);
const avisador = new Avisador(enviar);
avisador.retomar(base, Date.now());
setInterval(() => {
  avisador.revisar(Date.now()).catch((error) => console.error('Falló el avisador', error));
}, 1000).unref();

const servidor = serve(
  { fetch: crearApp(base, avisador, enviar).fetch, port: PUERTO, hostname: ANFITRION },
  ({ port }) => console.log(`Sazón en http://${ANFITRION}:${port}`),
);

function cerrar() {
  servidor.close(() => {
    base.sqlite.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', cerrar);
process.on('SIGINT', cerrar);
