// Regole su come una riga diventa "fatta" o "prevista", e su come si reinterpreta quando la modifico.
import { parseLine, type ParsedLine } from './parser';
import { monthOf } from './dates';

type Status = 'done' | 'planned';

interface Existing {
  raw: string;
  date: string;
  createdAt: string;
  amountCents: number | null;
  status: Status;
}

/** Nuova riga: data futura o frase tipo "devo pagare" = prevista, altrimenti fatta. Note e saldi sono sempre "fatti". */
export const statusForNew = (p: ParsedLine, today: string): Status =>
  (p.kind === 'expense' || p.kind === 'income') && (p.date > today || p.pending) ? 'planned' : 'done';

/**
 * Rilegge il testo modificato come se fosse stato scritto il giorno in cui la riga è nata:
 * "domani" scritto il 10 resta l'11 anche se lo correggo il 15.
 * Se il nuovo testo non ha una data, la riga resta nel suo giorno.
 */
export function reparse(line: Existing, text: string): ParsedLine {
  const p = parseLine(text, new Date(line.createdAt), monthOf(line.date));
  return p.hasExplicitDate ? p : { ...p, date: line.date };
}

/** Dopo una modifica: se la data va nel futuro diventa prevista, altrimenti mantiene lo stato che aveva. */
export function statusAfterEdit(line: Existing, p: ParsedLine, today: string): Status {
  if (p.kind === 'note' || p.kind === 'balance') return 'done';
  if (p.date > today || p.pending) return 'planned';
  if (line.amountCents === null) return 'done'; // era una nota, ora è una spesa nel passato
  return line.status;
}
