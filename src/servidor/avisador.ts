import { desc, eq } from 'drizzle-orm';
import type { Sesion } from '../compartido/esquemas.ts';
import { type Aviso, avisosDe } from '../motor/sesion.ts';
import type { Base } from './db/abrir.ts';
import { sesiones } from './db/esquema.ts';
import type { Enviar } from './push.ts';

/** Si el teléfono no dice que está a la vista en este tiempo, se considera bloqueado. */
const VISTA_MS = 15_000;
/** Un aviso más viejo que esto ya no se manda (por ejemplo, tras un reinicio). */
const TARDE_MS = 60_000;
/** Una comida que lleva abierta más que esto se da por olvidada. */
const OLVIDADA_MS = 6 * 60 * 60_000;

/** Manda por push lo que toca de la comida en curso, salvo que la estés viendo. */
export class Avisador {
  private sesion: Sesion | null = null;
  private avisos: Aviso[] = [];
  private enviados = new Set<string>();
  private vistaHasta = 0;
  private readonly enviar: Enviar;

  constructor(enviar: Enviar) {
    this.enviar = enviar;
  }

  /** Al arrancar, retoma la última comida si seguía abierta. */
  retomar({ db }: Base, ahora: number) {
    const ultima = db.select().from(sesiones).orderBy(desc(sesiones.creada)).limit(1).get();
    if (ultima) this.seguir(ultima.datos, ahora);
  }

  seguir(sesion: Sesion, ahora: number) {
    // Si dos teléfonos o un envío atrasado mandan una comida anterior, gana la más nueva.
    if (this.sesion && sesion.id !== this.sesion.id && sesion.creada < this.sesion.creada) return;
    if (this.sesion?.id !== sesion.id) this.enviados.clear();
    this.sesion = sesion;
    this.avisos = ahora - sesion.creada > OLVIDADA_MS ? [] : avisosDe(sesion, ahora);
  }

  olvidar(id: string) {
    if (this.sesion?.id !== id) return;
    this.sesion = null;
    this.avisos = [];
  }

  vista(aLaVista: boolean, ahora: number) {
    this.vistaHasta = aLaVista ? ahora + VISTA_MS : 0;
  }

  /** Se llama cada segundo. */
  async revisar(ahora: number) {
    const tocan = this.avisos.filter((a) => a.hora <= ahora);
    if (tocan.length === 0) return;
    this.avisos = this.avisos.filter((a) => a.hora > ahora);
    for (const a of tocan) {
      if (a.unaVez && this.enviados.has(a.id)) continue;
      if (a.unaVez) this.enviados.add(a.id);
      if (ahora < this.vistaHasta || ahora - a.hora > TARDE_MS) continue;
      await this.enviar(a);
    }
  }
}

export function guardarSesion({ db }: Base, sesion: Sesion): Sesion {
  return db.transaction((tx) => {
    const previa = tx.select().from(sesiones).where(eq(sesiones.id, sesion.id)).get();
    if (previa && previa.revision >= sesion.revision) return previa.datos;
    const fila = {
      id: sesion.id,
      revision: sesion.revision,
      creada: sesion.creada,
      servidaEl: sesion.servidaEl,
      datos: sesion,
    };
    tx.insert(sesiones).values(fila).onConflictDoUpdate({ target: sesiones.id, set: fila }).run();
    return sesion;
  });
}
