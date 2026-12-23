// Macro titoli: le righe con "#spesa", "#casa"… finiscono sotto il loro titolo, con il totale.

// Colori leggibili sia su bianco sia su nero.
export const TAG_COLORS = ['#FF9500', '#34C759', '#007AFF', '#AF52DE', '#FF2D55', '#30B0C7', '#D4A600', '#A2845E', '#5856D6', '#FF6B6B'];

/** Il colore scelto a mano, altrimenti sempre lo stesso colore automatico per la stessa categoria. */
export function tagColor(tag: string, chosen: Record<string, string> = {}): string {
  if (chosen[tag]) return chosen[tag];
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
}

export const tagLabel = (tag: string) => tag[0].toUpperCase() + tag.slice(1).replace(/_/g, ' ');

interface Groupable {
  id: number;
  tag: string | null;
  kind: 'expense' | 'income' | 'balance' | 'note';
  amountCents: number | null;
  isEstimate: boolean;
  recurringId?: number | null;
  inForecast?: boolean;
  raw?: string;
  /** Posto scelto a mano; null = ordine per data. */
  pos?: number | null;
}

export type ListItem<L> =
  | { type: 'line'; line: L }
  | { type: 'header'; tag: string; total: number; approx: boolean; color: string; date: string | null; empty: boolean }
  | { type: 'fixedHeader'; total: number; approx: boolean };

/**
 * In alto le spese fisse (↻), poi le righe senza categoria, poi un gruppo per categoria, nell'ordine in cui compaiono.
 * Una riga libera messa sotto una categoria (dopo una riga vuota) resta lì sotto: comincia un altro pezzo di nota.
 * Il totale del titolo è la somma delle spese meno le entrate.
 */
export function groupLines<L extends Groupable>(
  lines: L[],
  excluded: ReadonlySet<number>,
  chosen: Record<string, string> = {},
  /** Titoli scritti da soli ("#regali"), con la loro data: si vedono anche senza voci. */
  titles: ReadonlyMap<string, string | null> = new Map(),
): ListItem<L>[] {
  const fixed: L[] = [];
  const parts: { loose: L[]; tags: string[]; closed: boolean }[] = [{ loose: [], tags: [], closed: false }];
  const groups = new Map<string, L[]>();
  // Categoria rimasta con sole righe vuote e senza titolo: gli spazi valgono come righe libere
  const real = new Set(titles.keys());
  for (const l of lines) if (l.recurringId == null && l.tag && l.raw !== '') real.add(l.tag);
  for (const l of lines) {
    let part = parts[parts.length - 1];
    if (l.recurringId != null) fixed.push(l); // le fisse stanno tutte in alto
    else if (!l.tag || !real.has(l.tag)) {
      if (part.closed && l.pos != null) parts.push((part = { loose: [], tags: [], closed: false }));
      part.loose.push(l);
    } else {
      if (!groups.has(l.tag)) {
        groups.set(l.tag, []);
        part.tags.push(l.tag);
        part.closed ||= l.pos != null;
      }
      groups.get(l.tag)!.push(l);
    }
  }
  for (const tag of titles.keys()) {
    if (groups.has(tag)) continue;
    groups.set(tag, []);
    parts[parts.length - 1].tags.push(tag);
  }
  const items: ListItem<L>[] = [];
  if (fixed.length) {
    let total = 0;
    let approx = false;
    for (const l of fixed) {
      if (l.amountCents === null || excluded.has(l.id) || l.inForecast === false || l.kind !== 'expense') continue;
      total += l.amountCents;
      approx ||= l.isEstimate;
    }
    items.push({ type: 'fixedHeader', total, approx });
    for (const line of fixed) items.push({ type: 'line', line });
  }
  for (const part of parts) {
    for (const line of part.loose) items.push({ type: 'line', line });
    for (const tag of part.tags) {
      const ls = groups.get(tag)!;
      let total = 0;
      let approx = false;
      for (const l of ls) {
        if (l.amountCents === null || excluded.has(l.id) || l.kind === 'balance') continue;
        total += l.amountCents;
        approx ||= l.isEstimate;
      }
      items.push({
        type: 'header', tag, total, approx, color: tagColor(tag, chosen),
        date: titles.get(tag) ?? null, empty: ls.every((l) => l.raw === ''),
      });
      for (const line of ls) items.push({ type: 'line', line });
    }
  }
  return items;
}

/** Categoria in fondo alla nota: quello che scrivo lì sotto ci finisce dentro. null = ultima riga libera, o spazio. */
export function bottomTag<L extends Groupable>(items: ListItem<L>[]): string | null {
  let tag: string | null = null;
  for (const it of items) {
    if (it.type === 'header') tag = it.tag;
    else if (it.type === 'line' && (!it.line.tag || it.line.recurringId != null)) tag = null;
  }
  return tag;
}

/** Quello che si vede: delle categorie chiuse resta solo il titolo. */
export function hideClosed<L extends Groupable>(items: ListItem<L>[], closed: ReadonlySet<string>): ListItem<L>[] {
  let under: string | null = null;
  return items.filter((it) => {
    if (it.type === 'header') under = it.tag;
    if (it.type !== 'line') return true;
    if (it.line.recurringId != null || it.line.tag !== under) under = null;
    return under === null || !closed.has(under);
  });
}
