// Testo incollato con più righe → una riga per voce, come in una nota.

// Segni degli elenchi copiati da altre app: "- ", "• ", "☐ ", "1. ", "2) "…
const BULLET = /^\s*(?:[-–—•*◦▪·●○☐☑✓✔]+|\d{1,2}[.)])\s+/;

/** C'è più di una riga? (anche i separatori usati da Note di iPhone) */
export const hasLineBreak = (t: string) => /[\r\n\u2028\u2029\u0085\v\f]/.test(t);

/** Divide il testo in righe, toglie i segni d'elenco e le righe vuote. */
export function splitPasted(text: string): string[] {
  return text
    .split(/\r\n|[\r\n\u2028\u2029\u0085\v\f]/)
    .map((l) => l.replace(BULLET, '').trim())
    .filter(Boolean);
}
