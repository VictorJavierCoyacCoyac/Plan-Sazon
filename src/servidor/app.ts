import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Avisador } from './avisador.ts';
import type { Base } from './db/abrir.ts';
import type { Enviar } from './push.ts';
import { rutaPush } from './rutas/push.ts';
import { rutaRecetario } from './rutas/recetario.ts';
import { rutaSalud } from './rutas/salud.ts';
import { rutaSesiones } from './rutas/sesiones.ts';

export function crearApp(base: Base, avisador: Avisador, enviar: Enviar) {
  const app = new Hono();

  // Exigir JSON impide que otra página abierta en tu teléfono mande cambios a escondidas.
  app.use('/api/*', async (c, next) => {
    const cambia = !['GET', 'HEAD'].includes(c.req.method);
    if (cambia && !c.req.header('content-type')?.startsWith('application/json'))
      return c.json({ error: 'Se espera JSON' }, 415);
    await next();
  });
  app.route('/api/salud', rutaSalud(base));
  app.route('/api/recetario', rutaRecetario(base));
  app.route('/api/sesiones', rutaSesiones(base, avisador));
  app.route('/api/push', rutaPush(base, enviar));
  app.all('/api/*', (c) => c.json({ error: 'No existe esa ruta' }, 404));

  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'Algo falló en el servidor' }, 500);
  });

  app.use('*', serveStatic({ root: './dist' }));
  app.get('*', serveStatic({ path: './dist/index.html' }));
  return app;
}
