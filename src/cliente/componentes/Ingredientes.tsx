import type { Ingrediente, Receta } from '../../compartido/esquemas.ts';
import { gramos } from '../formato.ts';

type Item = Receta['ingredientes'][number];

export function Ingredientes({
  items,
  porId,
}: {
  items: Item[];
  porId: ReadonlyMap<string, Ingrediente> | undefined;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="ingredientes">
      {items.map((i) => (
        <li key={`${i.id}-${i.paso}`}>
          <b>{gramos(i.g)}</b>
          <span>
            {porId?.get(i.id)?.nombre ?? i.id.replaceAll('_', ' ')}
            {i.nota && <small> ({i.nota})</small>}
            {i.opcional && <small> opcional</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}
