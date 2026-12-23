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

/** Un pezzo di nota che si sposta intero: una categoria con le sue righe, oppure una riga libera (tag null). */
export interface Block {
  tag: string | null;
  ids: number[];
  blank: boolean;
  start: number;
  end: number;
}

function blocksOf<L extends Movable & { raw?: string }>(items: ListItem<L>[]): Block[] {
  const out: Block[] = [];
  items.forEach((it, i) => {
    if (it.type === 'header') out.push({ tag: it.tag, ids: [], blank: false, start: i, end: i });
    if (it.type !== 'line') return;
    const last = out[out.length - 1];
    if (!isFixed(it) && last?.tag && it.line.tag === last.tag) {
      last.ids.push(it.line.id);
      last.end = i;
    } else out.push({ tag: null, ids: [it.line.id], blank: (it.line.raw ?? '').trim() === '', start: i, end: i });
  });
  return out;
}

/** Dove può andare una categoria intera: mai dentro un'altra, né tra le fisse. null = resta dov'è. */
export function clampGroup<L extends Movable>(items: ListItem<L>[], tag: string, after: number): number | null {
  const fixed = items.filter(isFixed).length;
  const at = Math.max(after, fixed - 1);
  const b = blocksOf(items).find((x) => at >= x.start && at <= x.end);
  if (!b) return at;
  if (b.tag === tag) return null;
  return b.end - at <= at - b.start ? b.end : b.start - 1;
}

/** Pezzi della nota nel nuovo ordine, con la categoria "tag" sotto l'elemento "after". null = non cambia niente. */
export function dropGroup<L extends Movable>(items: ListItem<L>[], tag: string, after: number): Block[] | null {
  const at = clampGroup(items, tag, after);
  const blocks = blocksOf(items);
  const me = blocks.find((b) => b.tag === tag);
  if (at === null || !me || at === me.start - 1) return null;
  const rest = blocks.filter((b) => b !== me);
  const n = rest.filter((b) => b.end <= at).length;
  return [...rest.slice(0, n), me, ...rest.slice(n)];
}

/** Righe in ordine di data (a parità resta l'ordine di prima): fisse, voci libere e ogni categoria per conto suo. Spazi e titoli non si muovono. */
export function byDate<L extends Movable & { raw?: string; date: string }>(items: ListItem<L>[]): number[] {
  const groups: L[][] = [[]];
  let kind = '';
  let tag: string | null = null;
  for (const it of items) {
    if (it.type === 'header') tag = it.tag;
    if (it.type !== 'line') continue;
    if (isFixed(it) || it.line.tag !== tag) tag = null;
    const k = isFixed(it) ? 'fisse' : tag ? `#${tag}` : 'libere';
    if (k !== kind) groups.push([]);
    kind = k;
    groups[groups.length - 1].push(it.line);
  }
  const blank = (l: L) => (l.raw ?? '').trim() === '';
  return groups.flatMap((g) => {
    const sorted = g.filter((l) => !blank(l)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return g.map((l) => (blank(l) ? l.id : sorted.shift()!.id));
  });
}
