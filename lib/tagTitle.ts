// Titolo di una categoria scritto da solo: "#regali" lo crea, "#regali il 28" gli dà una data che vale per le voci sotto.
import { monthOf } from './dates';
import { parseLine, type MonthRef } from './parser';
import { stripMarks } from './rich';

export interface TagTitle {
  tag: string;
  /** null = solo il titolo, senza data. */
  date: string | null;
}

/** Nei titoli "28-12" e "28.12" sono una data, non una stima da 28 a 12. */
const slashDates = (t: string) =>
  t.replace(/(^|\s)(\d{1,2})[-.](\d{1,2})(?:[-.](\d{2,4}))?(?=\s|$)/g, (all, sp, d, m, y) =>
    (Number(d) >= 1 && Number(d) <= 31 && Number(m) >= 1 && Number(m) <= 12 ? `${sp}${d}/${m}${y ? `/${y}` : ''}` : all));

/** null se la riga non è un titolo (ha un importo, altre parole, si ripete…): in quel caso resta una riga normale. */
export function parseTagTitle(text: string, today: Date, view: MonthRef): TagTitle | null {
  const t = slashDates(stripMarks(text).trim());
  if ((t.match(/#/g) ?? []).length !== 1 || parseLine(t, today, view).amountCents !== null) return null;
  // Con un nome e una cifra finti il parser separa categoria e data: se avanza altro, non è un titolo
  const p = parseLine(`x 1 ${t}`, today, view);
  if (!p.tag || p.description !== 'x' || p.kind !== 'expense' || p.amountCents !== 100
    || p.isEstimate || p.recurring || p.pending || p.time || p.noDate) return null;
  return { tag: p.tag, date: p.hasExplicitDate ? p.date : null };
}

/** Titolo modificato toccandolo: "Regali", "Regali di Natale", "Regali 28-12". Il nome può avere più parole. */
export function parseTitleEdit(text: string, today: Date, view: MonthRef): TagTitle | null {
  const words = text.replace(/#/g, ' ').trim().split(/\s+/).filter(Boolean);
  // la data è in fondo: provo dal pezzo più lungo ("28 dicembre 2026") al più corto
  for (let i = 1; i <= words.length; i++) {
    const t = parseTagTitle(`#titolo ${words.slice(i).join(' ')}`, today, view);
    if (!t || (i < words.length && !t.date)) continue;
    const name = words.slice(0, i).join('_').toLowerCase();
    return /^\p{L}[\p{L}\p{N}_-]*$/u.test(name) ? { tag: name, date: t.date } : null;
  }
  return null;
}

interface Dated {
  raw: string;
  date: string;
  createdAt: string;
  ownDate?: boolean;
}

/**
 * La voce segue la data del titolo? Sì se nel testo non c'è una data e il suo giorno è quello in cui l'ho scritta,
 * o quello che le aveva già dato il titolo ("titleDate"). Se il giorno l'ho scelto io, vale il suo.
 */
export function followsTitle(l: Dated, titleDate: string | null): boolean {
  if (l.ownDate || l.raw.trim() === '') return false;
  const p = parseLine(l.raw, new Date(l.createdAt), monthOf(l.date));
  return !p.hasExplicitDate && (l.date === titleDate || l.date === p.date);
}

/** "Fisse", "Spese fisse:", "#fisse" da soli su una riga: quello che scrivo sotto si ripete ogni mese. */
export const isFixedTitle = (text: string): boolean =>
  /^#?(?:le\s+)?(?:mie\s+)?(?:spese[\s_]+)?fiss[ae]\s*:?$/i.test(stripMarks(text).trim());
