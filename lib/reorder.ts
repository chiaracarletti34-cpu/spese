// Trascinare una o più righe: dove possono andare e in che categoria finiscono.
import type { ListItem } from './tags';

interface Movable {
  id: number;
  tag: string | null;
  recurringId?: number | null;
}

const isFixed = <L extends Movable>(it: ListItem<L>) => it.type === 'line' && it.line.recurringId != null;

/** Posto valido più vicino. "after" = indice dell'elemento sotto cui va (-1 = in cima). Le fisse restano in alto, tra loro. */
export function clampSlot<L extends Movable>(items: ListItem<L>[], id: number, after: number): number {
  const fixed = items.filter(isFixed).length;
  const me = items.find((it) => it.type === 'line' && it.line.id === id);
  return me && isFixed(me) ? Math.min(after, fixed - 1) : Math.max(after, fixed - 1);
}

/** Le righe che si muovono insieme a "id": quelle scelte, nell'ordine che si vede. Fisse e non fisse non si mescolano. */
export function movingWith<L extends Movable>(items: ListItem<L>[], id: number, chosen: ReadonlySet<number>): L[] {
  const me = items.find((it) => it.type === 'line' && it.line.id === id);
  if (!me) return [];
  return items.flatMap((it) =>
    it.type === 'line' && (it === me || (chosen.has(it.line.id) && isFixed(it) === isFixed(me))) ? [it.line] : []);
}

/** Nuovo ordine e categoria se lascio le righe "moving" sotto l'elemento "after". null = non cambia niente. */
export function dropLines<L extends Movable>(items: ListItem<L>[], moving: L[], after: number): { ids: number[]; tag: string | null } | null {
  if (!moving.length) return null;
  const at = clampSlot(items, moving[0].id, after);
  const mine = new Set(moving.map((l) => l.id));
  const fixed = moving[0].recurringId != null;
  // La categoria è quella che si vede sopra: titolo, o riga che gli sta sotto
  let tag: string | null = null;
  for (let i = 0; i <= at && !fixed; i++) {
    const it = items[i];
    if (it.type === 'header') tag = it.tag;
    else if (it.type === 'line' && !mine.has(it.line.id) && (isFixed(it) || it.line.tag !== tag)) tag = null;
  }
  const ids: number[] = at < 0 ? [...mine] : [];
  const before: number[] = [];
  items.forEach((it, i) => {
    if (it.type === 'line') before.push(it.line.id);
    if (it.type === 'line' && !mine.has(it.line.id)) ids.push(it.line.id);
    if (i === at) ids.push(...mine);
  });
  const sameTag = fixed || moving.every((l) => l.tag === tag);
  return sameTag && ids.every((x, i) => x === before[i]) ? null : { ids, tag };
}

/** Testo senza la sua "#categoria": trascinata altrove, comanda il titolo sopra. */
export const withoutTag = (raw: string, tag: string | null) =>
  tag ? raw.replace(new RegExp(`\\s*#${tag}(?![\\p{L}\\p{N}_-])`, 'giu'), '').trim() : raw;
