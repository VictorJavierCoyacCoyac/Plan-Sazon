import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { z } from 'zod';

/** Lee y valida el JSON de la petición; responde 400 si no cumple. */
export async function cuerpo<T>(c: Context, esquema: z.ZodType<T>): Promise<T> {
  const crudo: unknown = await c.req.json().catch(() => undefined);
  const r = esquema.safeParse(crudo);
  if (!r.success)
    throw new HTTPException(400, { message: 'Los datos no tienen la forma esperada' });
  return r.data;
}
