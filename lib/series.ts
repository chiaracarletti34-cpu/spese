// Spese fisse: quando una riga dice "ogni mese", "ogni settimana", "ogni anno"… si ripete da sola.
// Funzioni pure: date sempre come stringhe locali YYYY-MM-DD, mesi come "YYYY-MM".

export type Unit = 'month' | 'week';

export interface SeriesRule {
  /** Data della prima volta (la riga scritta a mano). */
  startDate: string;
  every: number;
  unit: Unit;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const ymOfIndex = (i: number) => `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;

/** Giorno del mese, o l'ultimo se non esiste (il 31 a febbraio diventa il 28). */
export function instanceDate(ym: string, day: number): string {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${ym}-${pad(Math.min(day, last))}`;
}

/**
 * Tutte le volte successive alla prima, fino alla fine del mese upTo (compreso).
 * Mensili: lo stesso giorno ogni `every` mesi. Settimanali: ogni 7·`every` giorni.
 */
export function occurrences(r: SeriesRule, upTo: string): string[] {
  const out: string[] = [];
  const every = Math.max(1, r.every);
  if (r.unit === 'week') {
    const [y, m, d] = r.startDate.split('-').map(Number);
    for (let k = 1; k < 1000; k++) {
      const dt = new Date(y, m - 1, d + k * 7 * every);
      const iso = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
      if (iso.slice(0, 7) > upTo) break;
      out.push(iso);
    }
    return out;
  }
  const start = ymIndex(r.startDate.slice(0, 7));
  const day = Number(r.startDate.slice(8, 10));
  for (let i = start + every; i <= ymIndex(upTo); i += every) out.push(instanceDate(ymOfIndex(i), day));
  return out;
}
