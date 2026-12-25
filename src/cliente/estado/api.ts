export async function pedir<T>(ruta: string, cuerpo?: unknown, metodo = 'POST'): Promise<T> {
  const r = await fetch(`/api${ruta}`, {
    ...(cuerpo !== undefined && {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
      // Permite que termine aunque se bloquee la pantalla; el límite del navegador es 64 KB.
      keepalive: JSON.stringify(cuerpo).length < 30_000,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);
  return (await r.json()) as T;
}
