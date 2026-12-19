// I numeri in alto della pagina del mese.
import { parseLine, type MonthRef } from './parser';
import { isPlanned } from './status';

export interface PageLine {
  text: string;
  /** Giorno in cui è stata scritta, YYYY-MM-DD. */
  written: string;
}

export interface MonthTotals {
  /** Spese già pagate, in centesimi. */
  spent: number;
  /** Spese previste ancora da pagare, in centesimi. */
  toPay: number;
  /** Speso + Da pagare. */
  total: number;
}

const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** Somma le spese della pagina. Entrate, note senza importo e righe "saldo" non contano. */
export function monthTotals(lines: PageLine[], view: MonthRef, today: Date): MonthTotals {
  let spent = 0;
  let toPay = 0;
  for (const l of lines) {
    const p = parseLine(l.text, fromIso(l.written), view);
    if (p.kind !== 'expense' || p.amountCents === null) continue;
    if (isPlanned(p, today)) toPay += p.amountCents;
    else spent += p.amountCents;
  }
  return { spent, toPay, total: spent + toPay };
}
