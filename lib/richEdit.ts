// Scrittura con stili visibili (come in Note): il testo si vede già in grassetto/corsivo… mentre si scrive,
// senza i segni. Dentro resta salvato con i segni di rich.ts (**grassetto**, ~~barrato~~, __sottolineato__, *corsivo*).
// Qui ogni lettera ha i suoi stili: "b", "s", "u", "i" (in quest'ordine, dal segno più esterno al più interno).
import type { StyleKey } from './textStyle';

const ORDER: StyleKey[] = ['b', 's', 'u', 'i'];
const MARK: Record<StyleKey, string> = { b: '**', s: '~~', u: '__', i: '*' };
const RE: Record<StyleKey, RegExp> = { b: /\*\*(.+?)\*\*/g, s: /~~(.+?)~~/g, u: /__(.+?)__/g, i: /\*(.+?)\*/g };

export interface Styled {
  text: string;
  /** Stili di ogni lettera, es. "bi"; "" = normale. */
  st: string[];
}

const norm = (s: string) => ORDER.filter((k) => s.includes(k)).join('');

/** Testo con i segni → lettere con i loro stili (stesse regole di stripMarks). */
export function parseMarked(raw: string): Styled {
  let chars = [...raw];
  let st: string[] = chars.map(() => '');
  for (const k of ORDER) {
    const s = chars.join('');
    const drop = new Set<number>();
    const m = MARK[k].length;
    // indici per carattere (non per unità UTF-16): converto la posizione della stringa
    const idx: number[] = [];
    chars.forEach((c, i) => {
      for (let j = 0; j < c.length; j++) idx.push(i);
    });
    for (const match of s.matchAll(RE[k])) {
      const a = idx[match.index!];
      const b = idx[match.index! + match[0].length - 1];
      for (let i = a; i < a + m; i++) drop.add(i);
      for (let i = b - m + 1; i <= b; i++) drop.add(i);
      for (let i = a + m; i <= b - m; i++) st[i] = norm(st[i] + k);
    }
    chars = chars.filter((_, i) => !drop.has(i));
    st = st.filter((_, i) => !drop.has(i));
  }
  return { text: chars.join(''), st };
}

/** Tratti consecutivi con gli stessi stili. */
export function runs(s: Styled): { text: string; st: string }[] {
  const out: { text: string; st: string }[] = [];
  [...s.text].forEach((c, i) => {
    const last = out[out.length - 1];
    if (last && last.st === s.st[i]) last.text += c;
    else out.push({ text: c, st: s.st[i] });
  });
  return out;
}

/** Lettere con stili → testo con i segni da salvare. Gli spazi ai bordi restano fuori dai segni. */
export function serialize(s: Styled): string {
  return runs(s)
    .map(({ text, st }) => {
      if (!st || !text.trim()) return text;
      const lead = text.match(/^\s*/)![0];
      const trail = text.match(/\s*$/)![0];
      const core = text.slice(lead.length, text.length - trail.length);
      const open = ORDER.filter((k) => st.includes(k)).map((k) => MARK[k]);
      return lead + open.join('') + core + [...open].reverse().join('') + trail;
    })
    .join('');
}

/**
 * Il campo è cambiato da `s.text` a `next`: le lettere nuove prendono `typing` (scelto col pulsante B…)
 * o, se non c'è, lo stile della lettera prima, come in Note.
 */
export function applyEdit(s: Styled, next: string, typing: string | null): Styled {
  const a = [...s.text];
  const b = [...next];
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let q = 0;
  while (q < a.length - p && q < b.length - p && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
  const inserted = b.length - p - q;
  const style = typing ?? (p > 0 ? s.st[p - 1] : s.st[0] ?? '');
  const st = [...s.st.slice(0, p), ...Array<string>(inserted).fill(style), ...s.st.slice(a.length - q)];
  return { text: next, st };
}

/** Stili alla posizione del cursore (quelli della lettera prima). */
export const styleAt = (s: Styled, pos: number) => (pos > 0 ? s.st[pos - 1] ?? '' : s.st[0] ?? '');

/** Mette o toglie lo stile k sulla selezione (se tutta ce l'ha già, lo tolgo). */
export function toggleRange(s: Styled, start: number, end: number, k: StyleKey): Styled {
  const range = s.st.slice(start, end);
  const all = range.length > 0 && range.every((x) => x.includes(k));
  const st = s.st.map((x, i) => (i >= start && i < end ? norm(all ? x.replace(k, '') : x + k) : x));
  return { text: s.text, st };
}

/** Pulsante B… senza selezione: lo stile con cui continuo a scrivere. */
export const toggleTyping = (cur: string, k: StyleKey) => norm(cur.includes(k) ? cur.replace(k, '') : cur + k);
