// Saldo sul conto e quanto resterà a fine mese.
import { parseCents, parseLine, type MonthRef } from './parser';
import { isPlanned } from './status';

/** "1.200,50", "-30", "800 €" → centesimi; null se non è un importo. */
export function parseBalance(input: string): number | null {
  const s = input.replace(/€/g, '').replace(/\s/g, '');
  const neg = s.startsWith('-');
  const cents = parseCents(neg ? s.slice(1) : s);
  if (cents === null) return null;
  return neg ? -cents : cents;
}

export interface Page {
  view: MonthRef;
  lines: { text: string; written: string }[];
}

const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/**
 * Saldo a fine del mese guardato: saldo di oggi meno le spese ancora previste, più le entrate previste,
 * contando le pagine da questo mese fino a quello guardato.
 */
export function balanceAtEnd(balance: number, pages: Page[], today: Date): number {
  let out = balance;
  for (const { view, lines } of pages) {
    for (const l of lines) {
      const p = parseLine(l.text, fromIso(l.written), view);
      if ((p.kind !== 'expense' && p.kind !== 'income') || p.amountCents === null) continue;
      // Le entrate hanno importo negativo: sottrarle le aggiunge.
      if (isPlanned(p, today)) out -= p.amountCents;
    }
  }
  return out;
}
