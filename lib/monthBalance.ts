// Bilancio completo di un mese: uscite (già spese, fisse, previste), entrate (ricevute, previste),
// righe escluse dai conti e spese per categoria. Funzione pura, testabile senza database.

export interface BalanceLine {
  kind: 'expense' | 'income' | 'balance' | 'note';
  amountCents: number | null; // spesa positiva, entrata negativa
  isEstimate: boolean;
  status: 'done' | 'planned';
  rangeCents?: [number, number] | null;
  inForecast?: boolean;
  recurringId?: number | null;
  tag?: string | null;
}

export interface MonthBalanceData {
  spent: number;          // spese già fatte (fisse pagate comprese)
  fixedDue: number;       // fisse ancora da pagare
  fixedTotal: number;     // tutte le fisse del mese (pagate o no)
  planned: number;        // previste (non fisse) da pagare, valore prudente
  plannedLo: number;      // previste al meglio (minimo dei range)
  out: number;            // uscite totali = spent + fixedDue + planned
  income: number;         // entrate ricevute
  incomePlanned: number;  // entrate previste (fisse comprese)
  inc: number;            // entrate totali
  net: number;            // inc − out
  approx: boolean;        // c'è almeno una stima
  excluded: number;       // righe tolte dai conti
  tags: { tag: string | null; spent: number }[]; // uscite per categoria, dalla più alta
}

export function monthBalance(lines: BalanceLine[]): MonthBalanceData {
  const d: MonthBalanceData = {
    spent: 0, fixedDue: 0, fixedTotal: 0, planned: 0, plannedLo: 0, out: 0,
    income: 0, incomePlanned: 0, inc: 0, net: 0, approx: false, excluded: 0, tags: [],
  };
  const byTag = new Map<string | null, number>();
  for (const l of lines) {
    if (l.amountCents === null || l.kind === 'note' || l.kind === 'balance') continue;
    if (l.inForecast === false) {
      d.excluded += 1;
      continue;
    }
    d.approx ||= l.isEstimate;
    const planned = l.status === 'planned';
    if (l.kind === 'income') {
      if (planned) d.incomePlanned += -l.amountCents;
      else d.income += -l.amountCents;
      continue;
    }
    const fixed = l.recurringId != null;
    if (fixed) d.fixedTotal += l.amountCents;
    if (!planned) d.spent += l.amountCents;
    else if (fixed) d.fixedDue += l.amountCents;
    else {
      d.planned += l.amountCents;
      d.plannedLo += l.rangeCents ? l.rangeCents[0] : l.amountCents;
    }
    const tag = l.tag ?? null;
    byTag.set(tag, (byTag.get(tag) ?? 0) + l.amountCents);
  }
  d.out = d.spent + d.fixedDue + d.planned;
  d.inc = d.income + d.incomePlanned;
  d.net = d.inc - d.out;
  d.tags = [...byTag.entries()].map(([tag, spent]) => ({ tag, spent })).filter((t) => t.spent > 0).sort((a, b) => b.spent - a.spent);
  return d;
}
