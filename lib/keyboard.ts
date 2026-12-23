// Quanto spazio copre la tastiera in fondo allo schermo, per appoggiarci sopra la barra B I U S.

/**
 * iPhone: l'altezza che dice il sistema. Android: quell'altezza non comprende i tasti di sistema in basso (inset),
 * e su alcuni telefoni lo schermo si è già accorciato da solo (full → now): quella parte non la conto due volte.
 */
export function coveredBottom(o: { ios: boolean; keyboard: number; inset: number; full: number; now: number }): number {
  if (o.ios) return o.keyboard;
  if (o.keyboard <= 0) return o.inset; // tastiera staccata (tablet): la barra resta in fondo
  return Math.max(0, o.keyboard + o.inset - Math.max(0, o.full - o.now));
}
