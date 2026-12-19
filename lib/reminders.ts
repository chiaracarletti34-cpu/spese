// Quando e cosa notificare per le spese previste e fisse. Funzioni pure, testabili.
import { parseLine, type MonthRef } from './parser';
import { isPlanned } from './status';
import { formatEuro } from './format';

/** Quanti giorni prima (0 = il giorno stesso) e a che ora. Vale per tutte le spese. */
export interface ReminderConfig { days: number; hour: number; minute: number }
export const DEFAULT_REMINDER: ReminderConfig = { days: 1, hour: 9, minute: 0 };

export const REMINDER_DAYS = [0, 1, 2, 7];
export const daysLabel = (d: number) =>
  d === 0 ? 'Il giorno stesso' : d === 1 ? 'Il giorno prima' : d === 7 ? 'Una settimana prima' : `${d} giorni prima`;
const prefix = (d: number) => (d === 0 ? 'Oggi' : d === 1 ? 'Domani' : d === 7 ? 'Tra una settimana' : `Tra ${d} giorni`);

/** iOS tiene al massimo 64 notifiche programmate per app: tengo le più vicine. */
export const MAX_REMINDERS = 60;

/** Legge l'impostazione salvata (JSON); quella di default se manca o non è valida. */
export function parseReminderConfig(json: string | null | undefined): ReminderConfig {
  try {
    const c = JSON.parse(json ?? '') as ReminderConfig;
    if (REMINDER_DAYS.includes(c.days) && c.hour >= 0 && c.hour <= 23 && c.minute >= 0 && c.minute <= 59) {
      return { days: c.days, hour: c.hour, minute: c.minute };
    }
  } catch {
    // niente di salvato
  }
  return DEFAULT_REMINDER;
}

export const timeLabel = (c: ReminderConfig) => `${c.hour}:${String(c.minute).padStart(2, '0')}`;

export interface Reminder { at: Date; body: string }

export interface ReminderPage {
  view: MonthRef;
  lines: { text: string; written: string }[];
}

const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** "Domani: affitto – 400,00 €" per ogni spesa prevista (fisse comprese), solo se l'avviso non è già passato. */
export function remindersFor(pages: ReminderPage[], c: ReminderConfig, now: Date): Reminder[] {
  const out: Reminder[] = [];
  for (const { view, lines } of pages) {
    for (const l of lines) {
      const p = parseLine(l.text, fromIso(l.written), view);
      if (p.kind !== 'expense' || p.amountCents === null || !isPlanned(p, now)) continue;
      const [y, m, d] = p.date.split('-').map(Number);
      const at = new Date(y, m - 1, d - c.days, c.hour, c.minute);
      if (at <= now) continue;
      out.push({ at, body: `${prefix(c.days)}: ${p.description || 'spesa'} – ${formatEuro(p.amountCents)}` });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_REMINDERS);
}
