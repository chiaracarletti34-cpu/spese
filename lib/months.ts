// Mesi: il mese mostrato e come spostarsi avanti e indietro.
import type { MonthRef } from './parser';

const NOMI = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
];

/** Mese di una data (m: 1-12). */
export const monthOf = (d: Date): MonthRef => ({ y: d.getFullYear(), m: d.getMonth() + 1 });

/** Sposta di n mesi (n può essere negativo). */
export function addMonths(v: MonthRef, n: number): MonthRef {
  const i = v.y * 12 + (v.m - 1) + n;
  return { y: Math.floor(i / 12), m: (i % 12) + 1 };
}

/** "Dicembre 2026" */
export const monthLabel = (v: MonthRef) => `${NOMI[v.m - 1]} ${v.y}`;
