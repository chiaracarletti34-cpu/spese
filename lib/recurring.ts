// Spese fisse: una "regola" (affitto 400 il 5) che ogni mese diventa una riga prevista.
import { formatNumber } from './format';

/** "2026-12" */
export const ymOf = (iso: string) => iso.slice(0, 7);

export function ymAdd(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

/** Tutti i mesi da "from" a "to" compresi. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let ym = from; ym <= to; ym = ymAdd(ym, 1)) out.push(ym);
  return out;
}

/** Data della riga in quel mese: il giorno scelto, o l'ultimo del mese se non esiste (31 → 28 a febbraio). */
export function instanceDate(ym: string, day: number): string {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  // day 0 = "senza data" (s.d.): la metto a fine mese, così conta nel mese ma dopo le altre
  return `${ym}-${String(day === NO_DAY ? last : Math.min(day, last)).padStart(2, '0')}`;
}

interface Rule {
  kind: 'expense' | 'income' | 'note';
  description: string;
  amountCents: number;
  isEstimate: boolean;
  rangeCents: [number, number] | null;
  tag: string | null;
}

/** Testo della riga generata, rileggibile dal parser: "affitto 400 #casa", "~50", "50-60", "+1.200". */
export function instanceRaw(r: Rule): string {
  // promemoria fisso senza cifra: solo il testo
  if (r.kind === 'note') return [r.description, r.tag ? `#${r.tag}` : ''].filter(Boolean).join(' ');
  const abs = Math.abs(r.amountCents);
  const n = (c: number) => formatNumber(c, true);
  let amount = r.rangeCents ? `${n(r.rangeCents[0])}-${n(r.rangeCents[1])}` : n(abs);
  if (r.isEstimate && !r.rangeCents) amount = `~${amount}`;
  if (r.kind === 'income') amount = `+${amount}`;
  return [r.description, amount, r.tag ? `#${r.tag}` : ''].filter(Boolean).join(' ');
}

const ymIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

/** Mesi in cui tocca la spesa fissa: dal primo, ogni "every" mesi, fino a "upTo". */
export const monthsDue = (startYm: string, upTo: string, every: number) =>
  monthsBetween(startYm, upTo).filter((ym) => (ymIndex(ym) - ymIndex(startYm)) % Math.max(1, every) === 0);

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** Frequenze che si possono scegliere. */
export type Unit = 'month' | 'week' | 'day';
/** Settimane e giorni contano dalla data di partenza; i mesi dal giorno del mese. */
export const byDate = (unit?: Unit | null) => unit === 'week' || unit === 'day';

/** Settimanali (ogni settimana / ogni 2 settimane): si ripetono dal giorno di partenza ogni 7·every giorni. */
export const WEEKLY: { every: number; label: string }[] = [
  { every: 1, label: 'ogni settimana' },
  { every: 2, label: 'ogni 2 settimane' },
];

export const FREQUENCIES: { every: number; label: string }[] = [
  { every: 1, label: 'ogni mese' },
  { every: 2, label: 'ogni 2 mesi' },
  { every: 3, label: 'ogni 3 mesi' },
  { every: 6, label: 'ogni 6 mesi' },
  { every: 12, label: 'ogni anno' },
];

/** "il 5 di ogni mese", "il 10, ogni 3 mesi (da gennaio)", "il 15 gennaio, ogni anno" */
/** Giorno "senza data": la fissa c'è ma non ricordo il giorno. */
export const NO_DAY = 0;

const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/** Date (YYYY-MM-DD) di una fissa settimanale da startDate, ogni 7·every giorni, fino alla fine del mese upToYm. */
export function weeklyDates(startDate: string, every: number, upToYm: string): string[] {
  return stepDates(startDate, 7 * Math.max(1, every), upToYm);
}

/** Date (YYYY-MM-DD) da startDate ogni "step" giorni, fino alla fine del mese upToYm. */
export function stepDates(startDate: string, step: number, upToYm: string): string[] {
  const [y, m, d] = startDate.split('-').map(Number);
  const out: string[] = [];
  step = Math.max(1, step);
  for (let k = 0; k < 40000; k++) { // oltre un secolo di giorni: solo una sicurezza
    const dt = new Date(y, m - 1, d + k * step);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    if (iso.slice(0, 7) > upToYm) break;
    out.push(iso);
  }
  return out;
}

/** Tutte le occorrenze di una fissa fino a upToYm: chiave (per il registro dei mesi già creati) e data della riga. */
export function ruleOccurrences(
  r: { unit?: Unit; startYm: string; startDate?: string | null; every: number; day: number },
  upToYm: string,
): { key: string; date: string }[] {
  if (r.unit === 'week' && r.startDate) return weeklyDates(r.startDate, r.every, upToYm).map((d) => ({ key: d, date: d }));
  if (r.unit === 'day' && r.startDate) return stepDates(r.startDate, r.every, upToYm).map((d) => ({ key: d, date: d }));
  return monthsDue(r.startYm, upToYm, r.every).map((ym) => ({ key: ym, date: instanceDate(ym, r.day) }));
}

export function ruleLabel(day: number, every = 1, startYm?: string, unit: Unit = 'month', startDate?: string | null): string {
  if (unit === 'day') return every === 1 ? 'ogni giorno' : `ogni ${every} giorni`;
  if (unit === 'week') {
    const wd = startDate ? WEEKDAYS[new Date(Number(startDate.slice(0, 4)), Number(startDate.slice(5, 7)) - 1, Number(startDate.slice(8, 10))).getDay()] : '';
    return `${every === 1 ? 'ogni settimana' : `ogni ${every} settimane`}${wd ? `, di ${wd}` : ''}`;
  }
  if (day === NO_DAY) {
    if (every === 1) return 'senza data, ogni mese';
    if (every === 12) return 'senza data, ogni anno';
    return `senza data, ogni ${every} mesi`;
  }
  if (every === 1) return `il ${day} di ogni mese`;
  const from = startYm ? MONTHS[Number(startYm.slice(5, 7)) - 1] : '';
  if (every === 12) return `il ${day}${from ? ` ${from}` : ''}, ogni anno`;
  return `il ${day}, ogni ${every} mesi${from ? ` (da ${from})` : ''}`;
}

/** Opzioni del menu Ripeti (come su iPhone). */
export const REPEAT_OPTIONS: { unit: Unit; every: number; label: string; words: string }[] = [
  { unit: 'week', every: 1, label: 'Ogni settimana', words: 'ogni settimana' },
  { unit: 'week', every: 2, label: 'Ogni 2 settimane', words: 'ogni 2 settimane' },
  { unit: 'month', every: 1, label: 'Ogni mese', words: 'ogni mese' },
  { unit: 'month', every: 2, label: 'Ogni 2 mesi', words: 'ogni 2 mesi' },
  { unit: 'month', every: 3, label: 'Ogni 3 mesi', words: 'ogni 3 mesi' },
  { unit: 'month', every: 6, label: 'Ogni 6 mesi', words: 'ogni 6 mesi' },
  { unit: 'month', every: 12, label: 'Ogni anno', words: 'ogni anno' },
];

/** Etichetta di una regola salvata. */
export const labelOf = (r: { day: number; every: number; startYm: string; unit?: Unit; startDate?: string | null }) =>
  ruleLabel(r.day, r.every, r.startYm, r.unit ?? 'month', r.startDate);

/** Costo medio al mese di una fissa (settimanale: 52 volte l'anno / every). */
export const perMonthOf = (r: { amountCents: number; every: number; unit?: Unit }) =>
  r.unit === 'week' ? (r.amountCents * 52) / 12 / Math.max(1, r.every)
    : r.unit === 'day' ? (r.amountCents * 365) / 12 / Math.max(1, r.every)
    : r.amountCents / Math.max(1, r.every);

/** È tra le opzioni fisse del menu? (altrimenti è "Personalizza") */
export const isStandardRepeat = (unit: Unit, every: number) => REPEAT_OPTIONS.some((o) => o.unit === unit && o.every === every);
