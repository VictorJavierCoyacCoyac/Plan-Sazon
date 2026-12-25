import { useCallback, useEffect, useState } from 'react';
import type { Ingrediente, Recetario } from '../../compartido/esquemas.ts';
import { pedir } from './api.ts';

export interface Cocina extends Recetario {
  porId: Map<string, Ingrediente>;
}

export function useRecetario() {
  const [cocina, setCocina] = useState<Cocina | null>(null);
  const [falla, setFalla] = useState(false);
  const cargar = useCallback(async () => {
    setFalla(false);
    try {
      const r = await pedir<Recetario>('/recetario');
      setCocina({ ...r, porId: new Map(r.ingredientes.map((i) => [i.id, i])) });
    } catch {
      setFalla(true);
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);
  return { cocina, falla, cargar };
}
