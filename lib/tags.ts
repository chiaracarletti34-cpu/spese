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

export const tagLabel = (tag: string) => tag[0].toUpperCase() + tag.slice(1);

interface Groupable {
  id: number;
  tag: string | null;
  kind: 'expense' | 'income' | 'balance' | 'note';
  amountCents: number | null;
  isEstimate: boolean;
  recurringId?: number | null;
  inForecast?: boolean;
  raw?: string;
}

export type ListItem<L> =
  | { type: 'line'; line: L }
  | { type: 'header'; tag: string; total: number; approx: boolean; color: string; date: string | null; empty: boolean }
  | { type: 'fixedHeader'; total: number; approx: boolean };

/**
 * In alto le spese fisse (↻), poi le righe senza categoria (nell'ordine in cui le ho scritte), poi un gruppo per categoria,
 * nell'ordine in cui le categorie compaiono. Il totale del titolo è la somma delle spese meno le entrate.
 */
export function groupLines<L extends Groupable>(
  lines: L[],
  excluded: ReadonlySet<number>,
  chosen: Record<string, string> = {},
  /** Titoli scritti da soli ("#regali"), con la loro data: si vedono anche senza voci. */
  titles: ReadonlyMap<string, string | null> = new Map(),
): ListItem<L>[] {
  const fixed: L[] = [];
  const loose: L[] = [];
  const groups = new Map<string, L[]>();
  for (const l of lines) {
    if (l.recurringId != null) fixed.push(l); // le fisse stanno tutte in alto
    else if (!l.tag) loose.push(l);
    else {
      if (!groups.has(l.tag)) groups.set(l.tag, []);
      groups.get(l.tag)!.push(l);
    }
  }
  // Categoria rimasta con sole righe vuote: niente titolo, gli spazi tornano tra le righe libere
  for (const [tag, ls] of groups) {
    if (!titles.has(tag) && ls.every((l) => l.raw === '')) {
      loose.push(...ls);
      groups.delete(tag);
    }
  }
  for (const tag of titles.keys()) if (!groups.has(tag)) groups.set(tag, []);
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
  for (const line of loose) items.push({ type: 'line', line });
  for (const [tag, ls] of groups) {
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
  return items;
}
