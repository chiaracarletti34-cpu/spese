// Selezione di più righe: intervallo trascinato e spostamento su/giù.

/** Righe da a fino a b (in qualsiasi ordine), comprese. */
export function rangeIndexes(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(i);
  return out;
}

/**
 * Sposta di una riga in su (dir = -1) o in giù (+1) gli elementi selezionati.
 * Un gruppo già in cima (o in fondo) resta fermo; gli altri lo raggiungono, come in Note.
 */
export function moveSelected<T>(items: T[], selected: Set<T>, dir: -1 | 1): T[] {
  const out = [...items];
  const order = out.map((_, i) => i);
  if (dir === 1) order.reverse();
  for (const i of order) {
    const j = i + dir;
    if (j < 0 || j >= out.length) continue;
    if (selected.has(out[i]) && !selected.has(out[j])) [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
