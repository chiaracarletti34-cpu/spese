// Avvisi di una spesa, come in Calendario: "All'ora della spesa", "5 minuti prima" … "1 ora prima", "1 giorno prima".
// Un avviso è "quanti minuti prima dell'ora della spesa". Le spese senza ora ("tutto il giorno") contano
// all'ora scelta nelle impostazioni (di base le 9:00). Funzioni pure, testabili.
import type { ReminderConfig } from './reminder';

/** Salvato nella riga (o nella fissa). alerts null = automatico (impostazioni generali). v: versione del formato. */
export interface LineAlerts { time: string | null; alerts: number[] | null; v?: number }

const pad = (n: number) => String(n).padStart(2, '0');
export const hhmm = (h: number, m = 0) => `${pad(h)}:${pad(m)}`;

/** Le scelte, come in Calendario. */
export const ALERT_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];

/**
 * Legge quello salvato. Formati vecchi: {days, hour} e (v1) minuti prima della mezzanotte per le spese senza ora:
 * li porto ai minuti prima dell'ora (9:00 di base).
 */
export function parseLineAlerts(json: string | null | undefined, hour = 9): LineAlerts | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as Partial<LineAlerts> & Partial<ReminderConfig>;
    if (Array.isArray(o.days) && typeof o.hour === 'number') {
      return { time: null, alerts: o.days.map((d) => d * 1440), v: 2 };
    }
    const time = typeof o.time === 'string' && /^\d{2}:\d{2}$/.test(o.time) ? o.time : null;
    let alerts = Array.isArray(o.alerts) ? o.alerts.filter((x) => Number.isFinite(x)).slice(0, 4) : null;
    if (alerts && !o.v && !time) alerts = alerts.map((m) => m + hour * 60); // v1 → v2
    return { time, alerts, v: 2 };
  } catch {
    return null;
  }
}

/** Avviso automatico (uno solo, uguale per tutte), in minuti prima; [] = nessuno. */
export function defaultAlerts(general: ReminderConfig): number[] {
  return general.before == null ? [] : [general.before];
}

/** "All'ora della spesa", "10 minuti prima", "1 ora prima", "2 giorni prima", "1 settimana prima". */
export function alertLabel(m: number): string {
  if (m === 0) return "All'ora della spesa";
  if (m < 60) return `${m} minuti prima`;
  if (m < 1440) return m === 60 ? '1 ora prima' : `${m / 60} ore prima`;
  if (m === 10080) return '1 settimana prima';
  return m === 1440 ? '1 giorno prima' : `${m / 1440} giorni prima`;
}

/** Inizio della spesa: data + ora scritta, o l'ora delle spese senza orario. */
export function startOf(date: string, time: string | null, hour = 9): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time ? time.split(':').map(Number) : [hour, 0];
  return new Date(y, mo - 1, d, h, mi, 0);
}

/** Testo davanti alla notifica: "Oggi alle 15:00", "Domani", "Tra 10 minuti", "Tra 3 giorni"… */
export function alertPrefix(at: Date, date: string, time: string | null, hour = 9): string {
  const start = startOf(date, time, hour);
  const dayDiff = Math.round(
    (new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() -
      new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86400000,
  );
  const mins = Math.round((start.getTime() - at.getTime()) / 60000);
  const t = time ? ` alle ${time}` : '';
  if (mins < 0) return 'Promemoria'; // avviso personalizzato dopo l'inizio della spesa
  if (mins >= 0 && mins < 60 && time) return mins === 0 ? 'Adesso' : `Tra ${mins} minuti`;
  if (dayDiff === 0 && time && mins === 60) return 'Tra 1 ora';
  if (dayDiff === 0) return `Oggi${t}`;
  if (dayDiff === 1) return `Domani${t}`;
  if (dayDiff === 7) return `Tra una settimana${t}`;
  return `Tra ${dayDiff} giorni${t}`;
}
