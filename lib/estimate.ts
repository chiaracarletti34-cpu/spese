// Stime con due cifre ("30-50"): ogni riga conta la più alta, la più bassa o la media.

export type Counts = 'alta' | 'bassa' | 'media';

interface Estimate {
  kind: string;
  rangeCents: [number, number] | null;
  low?: number;
}

/** Valori della colonna "low": 0 = non ho scelto. */
const CODES: Counts[] = ['bassa', 'media', 'alta'];

/** Cosa conta questa riga. Se non ho scelto: spese la più alta, entrate la più bassa. */
export const countsOf = (l: Estimate): Counts => CODES[(l.low ?? 0) - 1] ?? (l.kind === 'income' ? 'bassa' : 'alta');

/** Tocco sulla scritta: alta → bassa → media → alta. Restituisce il valore da salvare. */
export function nextCounts(l: Estimate): number {
  const next: Record<Counts, Counts> = { alta: 'bassa', bassa: 'media', media: 'alta' };
  return CODES.indexOf(next[countsOf(l)]) + 1;
}

/** La cifra che conta, in centesimi (sempre positiva). */
export function countedCents(l: Estimate): number {
  const [lo, hi] = l.rangeCents ?? [0, 0];
  const c = countsOf(l);
  return c === 'alta' ? hi : c === 'bassa' ? lo : Math.round((lo + hi) / 2);
}
