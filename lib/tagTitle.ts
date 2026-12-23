// Titolo di una categoria scritto da solo: "#regali" lo crea, "#regali il 28" gli dà una data che vale per le voci sotto.
import { monthOf } from './dates';
import { parseLine, type MonthRef } from './parser';
import { stripMarks } from './rich';

export interface TagTitle {
  tag: string;
  /** null = solo il titolo, senza data. */
  date: string | null;
}

/** null se la riga non è un titolo (ha un importo, altre parole, si ripete…): in quel caso resta una riga normale. */
export function parseTagTitle(text: string, today: Date, view: MonthRef): TagTitle | null {
  const t = stripMarks(text).trim();
  if ((t.match(/#/g) ?? []).length !== 1 || parseLine(t, today, view).amountCents !== null) return null;
  // Con un nome e una cifra finti il parser separa categoria e data: se avanza altro, non è un titolo
  const p = parseLine(`x 1 ${t}`, today, view);
  if (!p.tag || p.description !== 'x' || p.kind !== 'expense' || p.amountCents !== 100
    || p.isEstimate || p.recurring || p.pending || p.time || p.noDate) return null;
  return { tag: p.tag, date: p.hasExplicitDate ? p.date : null };
}

interface Dated {
  raw: string;
  date: string;
  createdAt: string;
}

/**
 * La voce segue la data del titolo? Sì se nel testo non c'è una data e il suo giorno è quello in cui l'ho scritta,
 * o quello che le aveva già dato il titolo ("titleDate"). Se il giorno l'ho scelto io, vale il suo.
 */
export function followsTitle(l: Dated, titleDate: string | null): boolean {
  if (l.raw.trim() === '') return false;
  const p = parseLine(l.raw, new Date(l.createdAt), monthOf(l.date));
  return !p.hasExplicitDate && (l.date === titleDate || l.date === p.date);
}
