// Trascinare una riga: dove può andare e in che categoria finisce.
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

/** Nuovo ordine e categoria se lascio la riga "id" sotto l'elemento "after". null = non cambia niente. */
export function dropLine<L extends Movable>(items: ListItem<L>[], id: number, after: number): { ids: number[]; tag: string | null } | null {
  const at = clampSlot(items, id, after);
  const from = items.findIndex((it) => it.type === 'line' && it.line.id === id);
  const me = items[from];
  if (!me || me.type !== 'line' || at === from) return null;
  let tag = me.line.tag;
  if (!isFixed(me)) {
    // La categoria è quella che si vede sopra: titolo, o riga che gli sta sotto
    tag = null;
    for (let i = 0; i <= at; i++) {
      const it = items[i];
      if (it.type === 'header') tag = it.tag;
      else if (it.type === 'line' && i !== from && (isFixed(it) || it.line.tag !== tag)) tag = null;
    }
  }
  const ids: number[] = at < 0 ? [id] : [];
  const before: number[] = [];
  items.forEach((it, i) => {
    if (it.type === 'line') before.push(it.line.id);
    if (it.type === 'line' && i !== from) ids.push(it.line.id);
    if (i === at) ids.push(id);
  });
  return tag === me.line.tag && ids.every((x, i) => x === before[i]) ? null : { ids, tag };
}

/** Testo senza la sua "#categoria": trascinata altrove, comanda il titolo sopra. */
export const withoutTag = (raw: string, tag: string | null) =>
  tag ? raw.replace(new RegExp(`\\s*#${tag}(?![\\p{L}\\p{N}_-])`, 'giu'), '').trim() : raw;
