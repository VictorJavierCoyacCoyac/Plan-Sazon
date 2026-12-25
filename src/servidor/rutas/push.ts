import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { cuerpo } from '../cuerpo.ts';
import type { Base } from '../db/abrir.ts';
import { suscripciones } from '../db/esquema.ts';
import { type Enviar, llavesPush } from '../push.ts';

const esquemaSuscripcion = z.object({
  endpoint: z.url({ protocol: /^https$/ }),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

export function rutaPush(base: Base, enviar: Enviar) {
  const { db } = base;
  return new Hono()
    .get('/llave', (c) => c.json({ llave: llavesPush(base).publicKey }))
    .post('/suscribir', async (c) => {
      const { endpoint, keys } = await cuerpo(c, esquemaSuscripcion);
      const fila = { endpoint, p256dh: keys.p256dh, auth: keys.auth };
      db.insert(suscripciones)
        .values(fila)
        .onConflictDoUpdate({ target: suscripciones.endpoint, set: fila })
        .run();
      return c.json({ ok: true });
    })
    .post('/quitar', async (c) => {
      const { endpoint } = await cuerpo(c, z.strictObject({ endpoint: z.string() }));
      db.delete(suscripciones).where(eq(suscripciones.endpoint, endpoint)).run();
      return c.json({ ok: true });
    })
    .post('/probar', async (c) => {
      const enviados = await enviar({
        id: 'prueba',
        titulo: 'Los avisos funcionan',
        texto: 'Así te avisaré cuando termine cada paso.',
      });
      return c.json({ enviados });
    });
}
