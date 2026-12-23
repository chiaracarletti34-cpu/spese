// Regole su come una riga diventa "fatta" o "prevista", e su come si reinterpreta quando la modifico.
import { parseLine, type MonthRef, type ParsedLine } from './parser';
import { monthOf, shiftMonth } from './dates';
import { instanceDate, NO_DAY } from './recurring';

type Status = 'done' | 'planned';

interface Existing {
  raw: string;
  date: string;
  createdAt: string;
  amountCents: number | null;
  status: Status;
  tag?: string | null;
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
  let p = parseLine(text, new Date(line.createdAt), monthOf(line.date));
  // Categoria presa dal titolo sopra (nel testo non c'è "#"): resta anche se cambio il testo
  if (!p.tag && line.tag && p.kind !== 'balance' && !line.raw.includes('#') && !text.includes('#')) p = { ...p, tag: line.tag };
  return p.hasExplicitDate ? p : { ...p, date: line.date };
}

/** Dopo una modifica: se la data va nel futuro diventa prevista, altrimenti mantiene lo stato che aveva. */
export function statusAfterEdit(line: Existing, p: ParsedLine, today: string): Status {
  if (p.kind === 'note' || p.kind === 'balance') return 'done';
  if (p.date > today || p.pending) return 'planned';
  if (line.amountCents === null) return 'done'; // era una nota, ora è una spesa nel passato
  return line.status;
}

/**
 * Da quando parte una fissa "ogni mese" scritta nella pagina "view".
 * Se ho scritto il mese ("5 ottobre", "5/10") parte da lì, anche se sto guardando un altro mese;
 * se c'è solo il giorno ("il 5", "ogni 10 del mese") parte dal mese che sto guardando, anche se il giorno è già passato.
 */
export function fixedStartDate(text: string, p: ParsedLine, today: Date, view: MonthRef): string {
  if (p.unit === 'week' || p.unit === 'day' || (p.every !== 1 && !p.noDate)) return p.date;
  // Il mese è scritto se resta lo stesso anche rileggendo il testo da una pagina lontana.
  const far = parseLine(text, today, shiftMonth(view, 6));
  if (!p.noDate && far.date.slice(5, 7) === p.date.slice(5, 7)) return p.date;
  const ym = `${view.y}-${String(view.m).padStart(2, '0')}`;
  return instanceDate(ym, p.noDate ? NO_DAY : Number(p.date.slice(8, 10)));
}

/**
 * Data di una spesa aggiunta da "Speso", quindi già fatta: "il 10" scritto il 22 è il 10 di questo mese,
 * non del prossimo. Se ho scritto il mese ("10 gennaio") o il giorno deve ancora arrivare, resta la data letta.
 */
export function spentDate(text: string, p: ParsedLine, today: Date, view: MonthRef): string {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (p.recurring || !p.hasExplicitDate || p.date <= iso(today)) return p.date;
  const here = fixedStartDate(text, { ...p, every: 1, unit: 'month' }, today, view);
  return here <= iso(today) ? here : p.date;
}
