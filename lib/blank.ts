// Righe vuote, come in Note: uno spazio tra una voce e l'altra. Niente importo, niente data, fuori dai totali.

interface Placeable {
  id: number;
  raw: string;
  tag: string | null;
  recurringId?: number | null;
}

export const isBlank = (l: { raw: string }) => l.raw.trim() === '';

/**
 * Dove va una riga vuota nuova: in fondo al gruppo dell'ultima riga scritta (righe libere o #titolo).
 * "lines" sono le righe del mese nell'ordine in cui si vedono; "index" è il posto della riga vuota.
 */
export function blankSpot(lines: Placeable[]): { tag: string | null; index: number } {
  const own = lines.filter((l) => l.recurringId == null); // le fisse stanno in alto e nascono da sole
  if (!own.length) return { tag: null, index: lines.length };
  const { tag } = own.reduce((a, b) => (b.id > a.id ? b : a));
  let index = lines.length;
  while (lines[index - 1].recurringId != null || lines[index - 1].tag !== tag) index--;
  return { tag, index };
}
