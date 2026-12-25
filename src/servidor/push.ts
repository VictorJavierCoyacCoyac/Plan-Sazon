import { eq } from 'drizzle-orm';
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push';
import type { Aviso } from '../motor/sesion.ts';
import type { Base } from './db/abrir.ts';
import { ajustes, suscripciones } from './db/esquema.ts';

/** Contacto que piden los servicios de push. Genérico a propósito: no lleva tus datos. */
const CONTACTO = process.env.VAPID_CONTACTO ?? 'mailto:sazon@example.com';
/** Un aviso de cocina que llega tarde ya no sirve. */
const VIGENCIA_S = 120;
const REINTENTO_MS = 2000;

/** El teléfono quitó la app o el permiso. */
const yaNoExiste = (error: unknown) =>
  error instanceof WebPushError && [404, 410].includes(error.statusCode);

interface Llaves {
  publicKey: string;
  privateKey: string;
}

/** Llaves propias de este servidor; se crean la primera vez. */
export function llavesPush({ db }: Base): Llaves {
  const guardadas = db.select().from(ajustes).where(eq(ajustes.clave, 'vapid')).get();
  if (guardadas) return guardadas.valor as Llaves;
  const nuevas = generateVAPIDKeys();
  db.insert(ajustes).values({ clave: 'vapid', valor: nuevas }).run();
  return nuevas;
}

export type Enviar = (aviso: Pick<Aviso, 'id' | 'titulo' | 'texto'>) => Promise<number>;

/** Manda el aviso a todos tus teléfonos y devuelve a cuántos llegó. */
export function crearEnviar(base: Base): Enviar {
  const llaves = llavesPush(base);
  return async ({ id, titulo, texto }) => {
    const destinos = base.db.select().from(suscripciones).all();
    const contenido = JSON.stringify({ id, titulo, texto });
    const resultados = await Promise.all(
      destinos.map(async ({ endpoint, p256dh, auth }) => {
        const mandar = () =>
          sendNotification({ endpoint, keys: { p256dh, auth } }, contenido, {
            TTL: VIGENCIA_S,
            urgency: 'high',
            timeout: 10_000,
            vapidDetails: { subject: CONTACTO, ...llaves },
          });
        try {
          // Una suscripción recién creada a veces se rechaza la primera vez.
          await mandar().catch(async (error) => {
            if (!yaNoExiste(error)) throw error;
            await new Promise((r) => setTimeout(r, REINTENTO_MS));
            return mandar();
          });
          return true;
        } catch (error) {
          if (yaNoExiste(error)) {
            console.log('Se quitó un teléfono que ya no recibe avisos');
            base.db.delete(suscripciones).where(eq(suscripciones.endpoint, endpoint)).run();
          } else {
            const codigo = error instanceof WebPushError ? error.statusCode : 'sin respuesta';
            console.error(`No salió el aviso (${codigo})`);
          }
          return false;
        }
      }),
    );
    return resultados.filter(Boolean).length;
  };
}
