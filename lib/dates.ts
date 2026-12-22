// Piccole utility sulle date locali (sempre stringhe YYYY-MM-DD, mai UTC).
import type { MonthRef } from './parser';

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const todayIso = () => isoDate(new Date());

export const currentMonth = (): MonthRef => {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
};

export function shiftMonth({ y, m }: MonthRef, delta: number): MonthRef {
  const idx = y * 12 + (m - 1) + delta;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

export const monthOf = (iso: string): MonthRef => ({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) });

export const sameMonth = (a: MonthRef, b: MonthRef) => a.y === b.y && a.m === b.m;

/** Primo e ultimo giorno del mese come stringhe, per le query. */
export function monthBounds({ y, m }: MonthRef): [string, string] {
  const mm = String(m).padStart(2, '0');
  return [`${y}-${mm}-01`, `${y}-${mm}-31`];
}

/** Ultimo giorno reale del mese, es. "2027-02-28". */
export function monthEnd({ y, m }: MonthRef): string {
  const d = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Anni del calendario: 10 prima e 30 dopo quello attuale, più quelli che servono (con dati, o che sto guardando). */
export function calendarYears(currentYear: number, needed: number[]): number[] {
  const from = needed.reduce((a, y) => Math.min(a, y), currentYear - 10);
  const to = needed.reduce((a, y) => Math.max(a, y), currentYear + 30);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
