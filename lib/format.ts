// Importi in formato italiano: 1.200,50 €
// Scritto a mano (niente Intl) così è uguale su ogni telefono.

/** Centesimi → "1.200,50 €". I negativi hanno il segno meno davanti: "-12,00 €". */
export function formatEuro(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  const euros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = String(abs % 100).padStart(2, '0');
  return `${sign}${euros},${dec} €`;
}

/** "2026-12-05" → "05/12" */
export const formatShortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
