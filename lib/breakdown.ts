// Dettaglio dietro i numeri in alto: le spese del mese divise in Spese, Previste e Fisse.
import { parseLine, type MonthRef } from './parser';
import { isPlanned } from './status';

export type Which = 'spent' | 'toPay' | 'total';

export interface BreakdownLine {
  text: string;
  written: string;
  seriesId: number | null;
}

export interface BreakdownItem {
  description: string;
  date: string;
  cents: number;
  planned: boolean;
  fixed: boolean;
}

export interface BreakdownGroup {
  title: 'Spese' | 'Previste' | 'Fisse';
  total: number;
  items: BreakdownItem[];
}

const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/**
 * Spese della pagina per il numero toccato (Speso = pagate, Da pagare = previste, Totale = tutte),
 * in ordine di data. Fisse = righe che si ripetono; le altre vanno in Spese o Previste. I gruppi vuoti non ci sono.
 */
export function monthBreakdown(lines: BreakdownLine[], view: MonthRef, today: Date, which: Which): BreakdownGroup[] {
  const groups: BreakdownGroup[] = [
    { title: 'Spese', total: 0, items: [] },
    { title: 'Previste', total: 0, items: [] },
    { title: 'Fisse', total: 0, items: [] },
  ];
  for (const l of lines) {
    const p = parseLine(l.text, fromIso(l.written), view);
    if (p.kind !== 'expense' || p.amountCents === null) continue;
    const planned = isPlanned(p, today);
    if ((which === 'spent' && planned) || (which === 'toPay' && !planned)) continue;
    const fixed = l.seriesId !== null;
    const g = groups[fixed ? 2 : planned ? 1 : 0];
    g.items.push({ description: p.description || l.text.trim(), date: p.date, cents: p.amountCents, planned, fixed });
    g.total += p.amountCents;
  }
  for (const g of groups) g.items.sort((a, b) => a.date.localeCompare(b.date));
  return groups.filter((g) => g.items.length);
}
