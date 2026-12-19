// Totali del mese. Funzione pura, testabile senza database.

export interface TotalsInput {
  kind: 'expense' | 'income' | 'balance' | 'note';
  amountCents: number | null;
  isEstimate: boolean;
  status: 'done' | 'planned';
  rangeCents?: [number, number] | null;
  inForecast?: boolean; // false = prevista/fissa non inclusa
  recurringId?: number | null; // riga di una spesa fissa
}

export interface Totals {
  spent: number;            // spese fatte
  spentHasEstimate: boolean;
  income: number;           // entrate ricevute (positivo)
  incomeHasEstimate: boolean;
  planned: number;          // spese previste non ancora fatte
  plannedHasEstimate: boolean;
  plannedLo: number;        // previste, scenario migliore (minimo dei range)
  plannedHi: number;        // previste, scenario peggiore (massimo dei range)
  plannedOff: number;       // previste che ho deciso di non includere
  plannedIncome: number;    // entrate previste (positivo)
  estimated: number;        // quota stimata delle spese del mese
  fixed: number;            // spese fisse del mese (pagate o no)
  fixedDue: number;         // fisse del mese ancora da pagare
  fixedOff: number;         // fisse che ho deciso di non contare
  spentOff: number;         // spese fatte tolte dai conti (non verificate / da non considerare)
  incomeOff: number;        // entrate tolte dai conti
}

export function monthTotals(lines: TotalsInput[]): Totals {
  const t: Totals = {
    spent: 0, spentHasEstimate: false, income: 0, incomeHasEstimate: false,
    planned: 0, plannedHasEstimate: false, plannedLo: 0, plannedHi: 0, plannedOff: 0, plannedIncome: 0, estimated: 0, fixed: 0, fixedDue: 0, fixedOff: 0, spentOff: 0, incomeOff: 0,
  };
  for (const l of lines) {
    if (l.amountCents === null || l.kind === 'note' || l.kind === 'balance') continue;
    const planned = l.status === 'planned';
    const fixedExpense = l.recurringId != null && l.kind === 'expense';
    if (l.inForecast === false) {
      if (fixedExpense) t.fixedOff += 1;
      else if (planned) t.plannedOff += 1;
      else if (l.kind === 'income') t.incomeOff += 1;
      else t.spentOff += 1;
      continue;
    }
    // Spesa fissa: ha il suo totale; quando arriva il giorno conta anche come spesa fatta.
    if (fixedExpense) {
      t.fixed += l.amountCents;
      if (!planned) {
        t.spent += l.amountCents;
        t.spentHasEstimate ||= l.isEstimate;
      } else t.fixedDue += l.amountCents;
      if (l.isEstimate) t.estimated += l.amountCents;
      continue;
    }
    if (l.kind === 'income') {
      if (planned) t.plannedIncome += -l.amountCents;
      else {
        t.income += -l.amountCents;
        t.incomeHasEstimate ||= l.isEstimate;
      }
      continue;
    }
    if (planned) {
      t.planned += l.amountCents;
      t.plannedHasEstimate ||= l.isEstimate;
      t.plannedLo += l.rangeCents ? l.rangeCents[0] : l.amountCents;
      t.plannedHi += l.rangeCents ? l.rangeCents[1] : l.amountCents;
    } else {
      t.spent += l.amountCents;
      t.spentHasEstimate ||= l.isEstimate;
    }
    if (l.isEstimate) t.estimated += l.amountCents;
  }
  return t;
}
