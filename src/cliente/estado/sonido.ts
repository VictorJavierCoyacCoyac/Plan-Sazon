import type { Bloque } from '../../compartido/esquemas.ts';

let audio: AudioContext | null = null;

/** iOS solo deja sonar después de un toque: se llama desde los botones. */
export function prepararSonido() {
  audio ??= new AudioContext();
  // Que suene aunque el iPhone esté en silencio (Safari 16.4 o posterior).
  const sesion = (navigator as { audioSession?: { type: string } }).audioSession;
  if (sesion) sesion.type = 'playback';
  void audio.resume();
}

function nota(frecuencia: number, en: number, dura: number, forma: OscillatorType) {
  if (!audio) return;
  const inicio = audio.currentTime + en;
  const oscilador = audio.createOscillator();
  const volumen = audio.createGain();
  oscilador.type = forma;
  oscilador.frequency.value = frecuencia;
  volumen.gain.setValueAtTime(0.0001, inicio);
  volumen.gain.exponentialRampToValueAtTime(0.5, inicio + 0.015);
  volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + dura);
  oscilador.connect(volumen).connect(audio.destination);
  oscilador.start(inicio);
  oscilador.stop(inicio + dura);
}

/** Sartén: tres toques agudos y rápidos. Arrocera: campana grave. Tú: dos notas que suben. */
export function sonar(recurso: Bloque['recurso']) {
  if (recurso === 'sarten') for (const t of [0, 0.18, 0.36]) nota(1320, t, 0.14, 'square');
  else if (recurso === 'arrocera') for (const t of [0, 0.8]) nota(440, t, 0.75, 'sine');
  else [660, 880].forEach((f, i) => void nota(f, i * 0.22, 0.3, 'triangle'));
}
