// Prevista o pagata: una spesa con data futura è "prevista" e diventa pagata da sola il giorno dopo la sua data.
import type { ParsedLine } from './parser';
import { toIso } from './parser';

/** Data locale di oggi in formato YYYY-MM-DD. */
export const todayIso = (today: Date) =>
  toIso({ y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() });

/**
 * true = prevista (si vede in grigio).
 * - data futura → prevista;
 * - data di oggi scritta apposta ("il 19", "oggi") o "devo pagare" → prevista fino a domani;
 * - riga senza data → è la data di oggi: già pagata;
 * - righe senza importo (note) e saldi: mai previste.
 */
export function isPlanned(p: ParsedLine, today: Date): boolean {
  if (p.amountCents === null || p.kind === 'balance' || p.kind === 'note') return false;
  const t = todayIso(today);
  if (p.date > t) return true;
  return p.date === t && (p.hasExplicitDate || p.pending);
}
