import { Hono } from 'hono';
import type { Base } from '../db/abrir.ts';

export function rutaSalud({ sqlite }: Base) {
  return new Hono().get('/', (c) => {
    try {
      sqlite.prepare('SELECT count(*) FROM ajustes').get();
      return c.json({ ok: true });
    } catch (error) {
      console.error('Falla de la base de datos', error);
      return c.json({ ok: false }, 503);
    }
  });
}
