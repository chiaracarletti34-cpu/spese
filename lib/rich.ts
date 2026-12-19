// Grassetto, corsivo… su singole parole, come in Note.
// Nel testo della riga si salvano dei segni: **grassetto**, *corsivo*, __sottolineato__, ~~barrato~~.
// Mentre scrivo si vedono i segni; nella nota si vedono le parole formattate.
import type { StyleKey } from './textStyle';

export const MARK: Record<StyleKey, string> = { b: '**', i: '*', u: '__', s: '~~' };

const RE: [StyleKey, RegExp][] = [
  ['b', /\*\*(.+?)\*\*/g],
  ['s', /~~(.+?)~~/g],
  ['u', /__(.+?)__/g],
  ['i', /\*(.+?)\*/g], // dopo il grassetto, così "**x**" non diventa corsivo
];

/** Testo senza segni (per il parser e per mostrarlo). */
export function stripMarks(s: string): string {
  let out = s;
  for (const [, re] of RE) out = out.replace(re, '$1');
  return out;
}

const key = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** Parola (minuscola, senza punteggiatura) → stili, letti dal testo con i segni. */
export function styledWords(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  let s = raw;
  for (const [k, re] of RE) {
    s = s.replace(re, (_, inner: string) => {
      for (const w of stripMarks(inner).split(/\s+/)) {
        const kw = key(w);
        if (!kw) continue;
        const prev = map.get(kw) ?? '';
        if (!prev.includes(k)) map.set(kw, prev + k);
      }
      return inner;
    });
  }
  return map;
}

/** Divide il testo da mostrare in pezzi con il loro stile (spazi compresi). */
export function richSegments(text: string, raw: string): { text: string; style: string }[] {
  const map = styledWords(raw);
  if (map.size === 0) return [{ text, style: '' }];
  const out: { text: string; style: string }[] = [];
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    const style = /^\s+$/.test(part) ? '' : map.get(key(part)) ?? '';
    const last = out[out.length - 1];
    if (last && last.style === style) last.text += part;
    else out.push({ text: part, style });
  }
  return out;
}

/**
 * Applica uno stile alla selezione; senza selezione, alla parola dove c'è il cursore.
 * Se la parola è già con quello stile, lo toglie. Restituisce il testo e la nuova selezione.
 */
export function wrapSelection(value: string, sel: { start: number; end: number }, k: StyleKey) {
  const m = MARK[k];
  let { start, end } = sel;
  if (start === end) {
    while (start > 0 && !/\s/.test(value[start - 1])) start--;
    while (end < value.length && !/\s/.test(value[end])) end++;
    if (start === end) return { value, start: sel.start, end: sel.end };
  }
  const word = value.slice(start, end);
  // già formattata (segni dentro o intorno alla selezione) → tolgo
  if (word.length > 2 * m.length && word.startsWith(m) && word.endsWith(m) && !(k === 'i' && word.startsWith('**') && !word.startsWith('***'))) {
    const inner = word.slice(m.length, -m.length);
    return { value: value.slice(0, start) + inner + value.slice(end), start, end: start + inner.length };
  }
  if (value.slice(start - m.length, start) === m && value.slice(end, end + m.length) === m) {
    return { value: value.slice(0, start - m.length) + word + value.slice(end + m.length), start: start - m.length, end: end - m.length };
  }
  return { value: value.slice(0, start) + m + word + m + value.slice(end), start: start + m.length, end: end + m.length };
}
