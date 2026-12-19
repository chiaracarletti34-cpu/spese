// Quando e cosa notificare per una spesa prevista. Funzione pura, testabile.
import { formatLineAmount, formatNumber } from './format';
import { alertPrefix, defaultAlerts, startOf, type LineAlerts } from './alerts';

interface ReminderLine {
  kind: 'expense' | 'income' | 'balance' | 'note';
  description: string;
  amountCents: number | null;
  isEstimate: boolean;
  rangeCents: [number, number] | null;
  date: string;
  status: 'done' | 'planned';
  recurringId?: number | null;
}

export const REMINDER_HOUR = 9;

/** Quando arrivano i promemoria: quanti giorni prima (0 = il giorno stesso) e a che ora. */
/** Avviso automatico: before = minuti prima (null = nessuno), hour = ora delle spese senza orario. days: formato vecchio. */
export interface ReminderConfig { days: number[]; hour: number; before?: number | null }
export const DEFAULT_REMINDERS: ReminderConfig = { days: [1], hour: REMINDER_HOUR, before: 1440 }; // una sola notifica: il giorno prima alle 9
export const REMINDER_DAYS = [7, 3, 1, 0];
export const daysLabel = (d: number) =>
  d === 0 ? 'Il giorno stesso' : d === 1 ? 'Il giorno prima' : d === 7 ? 'Una settimana prima' : `${d} giorni prima`;

/** Legge un promemoria salvato (JSON); null se assente o non valido. */
export function parseReminder(json: string | null | undefined): ReminderConfig | null {
  if (!json) return null;
  try {
    const c = JSON.parse(json) as ReminderConfig;
    if (!Array.isArray(c.days) || typeof c.hour !== 'number') return null;
    return { days: c.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 30), hour: Math.min(23, Math.max(0, Math.round(c.hour))) };
  } catch {
    return null;
  }
}

export interface Reminder { at: Date; body: string }

/**
 * Notifiche di una prevista o fissa. Senza "la": quelle generali (giorni prima all'ora scelta).
 * Con "la": l'ora della spesa (se c'è) e gli avvisi scelti per lei. Solo quelle non ancora passate.
 */
/** "370 €" / "−50 €": saldo arrotondato all'euro, per il testo della notifica. */
const roundEuro = (c: number) => {
  const r = Math.round(c / 100) * 100;
  return r < 0 ? `−${formatNumber(-r, true)} €` : `${formatNumber(r, true)} €`;
};

/**
 * Testo della notifica:
 *   "Domani: bollo auto – 120,00 € · poi ti restano 370 €"
 *   "Oggi: affitto – 400,00 € (fissa) · poi ti restano 90 €"
 *   "Domani entra: stipendio +1.200,00 €"
 * after = saldo del conto dopo questa spesa (null = saldo non impostato: niente "poi ti restano").
 */
export function reminderBody(line: ReminderLine, prefix: string, after?: number | null): string {
  if (line.kind === 'note') return `${prefix}: ${line.description || 'promemoria'}`;
  const amount = formatLineAmount(line.kind, line.amountCents!, line.isEstimate, line.rangeCents);
  if (line.kind === 'income') return `${prefix} entra: ${line.description || 'entrata'} ${amount}`;
  const fixed = line.recurringId != null ? ' (fissa)' : '';
  const rest = after == null ? '' : after >= 0 ? ` · poi ti restano ${roundEuro(after)}` : ` · il conto va a ${roundEuro(after)}`;
  return `${prefix}: ${line.description || 'spesa'} – ${amount}${fixed}${rest}`;
}

export function remindersFor(
  line: ReminderLine,
  now: Date,
  cfg: ReminderConfig = DEFAULT_REMINDERS,
  la?: LineAlerts | null,
  after?: number | null,
): Reminder[] {
  if (line.status !== 'planned' || line.kind === 'balance') return [];
  // Promemoria fisso senza cifra ("ogni 15 del mese regali"): notifica solo con il testo.
  const fixedNote = line.kind === 'note' && line.recurringId != null;
  if (!fixedNote && (line.amountCents === null || line.kind === 'note')) return [];
  const time = la?.time ?? null;
  const before = cfg.before !== undefined ? cfg.before : cfg.days.length ? Math.max(...cfg.days) * 1440 : null;
  const alerts = la?.alerts ?? defaultAlerts({ ...cfg, before });
  const start = startOf(line.date, time, cfg.hour);
  return [...new Set(alerts)]
    .sort((a, b) => b - a)
    .map((m) => {
      const at = new Date(start.getTime() - m * 60000);
      return { at, body: reminderBody(line, alertPrefix(at, line.date, time, cfg.hour), after) };
    })
    .filter((r) => r.at.getTime() > now.getTime());
}

/** Testo della riga ricostruito dopo che ho inserito la cifra vera al posto della stima. */
export const rawWithAmount = (description: string, amountText: string) =>
  description ? `${description} ${amountText}` : amountText;
