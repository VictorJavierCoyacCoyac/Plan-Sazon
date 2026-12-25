export const hora = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });

export function cuenta(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const minutos = (ms: number) => Math.max(1, Math.round(ms / 60_000));

export const gramos = (g: number) => `${g >= 10 ? Math.round(g) : Math.round(g * 10) / 10} g`;
