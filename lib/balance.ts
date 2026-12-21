// Saldo del conto: parte dall'ultima riga "saldo" e applica entrate e spese successive.

export interface Movement {
  id: number;
  kind: 'expense' | 'income' | 'balance';
  amountCents: number; // spesa positiva, entrata negativa, saldo = valore del conto
  date: string;
  status: 'done' | 'planned';
  isEstimate: boolean;
  range?: [number, number] | null; // "10-20": estremi positivi
  inForecast?: boolean;            // false = prevista tolta dalla previsione
  description?: string;
  fixed?: boolean;                 // riga di una spesa fissa
}

export interface BalanceValue {
  value: number;
  approx: boolean; // contiene stime o previste
  worst: number;   // scenario peggiore: spese al massimo del range, entrate al minimo
  best: number;    // scenario migliore
}

const after = (m: Movement, a: Movement) => m.date > a.date || (m.date === a.date && m.id > a.id);

/**
 * Da cosa è fatto il saldo a "until": l'ultimo saldo impostato e tutti i movimenti dopo,
 * anche quelli tolti dai conti (inForecast false), per poterli rimettere. In ordine di data.
 */
export function balanceItems(items: Movement[], until: string): { anchor: Movement | null; items: Movement[] } {
  let anchor: Movement | null = null;
  for (const m of items) {
    if (m.kind !== 'balance' || m.date > until) continue;
    if (!anchor || after(m, anchor)) anchor = m;
  }
  if (!anchor) return { anchor: null, items: [] };
  const a = anchor;
  const list = items
    .filter((m) => m.kind !== 'balance' && m.date <= until && after(m, a))
    .sort((x, y) => (x.date === y.date ? x.id - y.id : x.date < y.date ? -1 : 1));
  return { anchor, items: list };
}

/**
 * Saldo alla fine del giorno "until".
 * includePlanned=false → saldo reale (solo movimenti fatti); true → previsione.
 * Le righe in "excluded" (simulazione) non contano.
 */
export function balanceAt(
  items: Movement[],
  until: string,
  includePlanned: boolean,
  excluded: ReadonlySet<number> = new Set(),
): BalanceValue | null {
  let anchor: Movement | null = null;
  for (const m of items) {
    if (m.kind !== 'balance' || m.date > until || excluded.has(m.id)) continue;
    if (!anchor || after(m, anchor)) anchor = m;
  }
  if (!anchor) return null;

  let value = anchor.amountCents;
  let worst = value;
  let best = value;
  let approx = anchor.isEstimate;
  for (const m of items) {
    if (m.kind === 'balance' || excluded.has(m.id) || m.date > until || !after(m, anchor)) continue;
    if (m.inForecast === false) continue; // tolta a mano (prevista o fissa): non conta
    if (m.status === 'planned') {
      if (!includePlanned) continue;
      approx = true;
    }
    value -= m.amountCents;
    approx ||= m.isEstimate;
    if (m.range) {
      const [lo, hi] = m.range;
      // spesa: peggio = paghi il massimo; entrata (importo negativo): peggio = ricevi il minimo
      if (m.kind === 'expense') { worst -= hi; best -= lo; } else { worst += lo; best += hi; }
    } else {
      worst -= m.amountCents;
      best -= m.amountCents;
    }
  }
  return { value, approx, worst, best };
}
