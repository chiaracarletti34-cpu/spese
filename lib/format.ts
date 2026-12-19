// Formattazione italiana di importi e date. Niente Intl: risultato identico su ogni telefono.

const MONTHS = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
];

/** 123456 → "1.234,56". Con compact, i centesimi a zero spariscono: 5000 → "50". */
export function formatNumber(cents: number, compact = false): string {
  const abs = Math.abs(cents);
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = String(abs % 100).padStart(2, '0');
  const body = compact && dec === '00' ? int : `${int},${dec}`;
  return (cents < 0 ? '-' : '') + body;
}

/** "1.234,56 €" */
export const formatEuro = (cents: number) => (cents < 0 ? `−${formatNumber(-cents)} €` : `${formatNumber(cents)} €`); // segno meno vero

/** Importo di una riga: preciso "20,00 €", stima "≈ 50 €", range "≈ 30–40 €". */
export function formatAmount(cents: number, isEstimate: boolean, range: [number, number] | null): string {
  if (range) return `≈ ${formatNumber(range[0], true)}–${formatNumber(range[1], true)} €`;
  if (isEstimate) return `≈ ${formatNumber(cents, true)} €`;
  return formatEuro(cents);
}

/** "2026-12-05" → "05/12" */
export const formatShortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** { y: 2026, m: 12 } → "Dicembre 2026" (anno omesso se è quello corrente) */
export function formatMonth(y: number, m: number, currentYear: number): string {
  const name = MONTHS[m - 1];
  const cap = name[0].toUpperCase() + name.slice(1);
  return y === currentYear ? cap : `${cap} ${y}`;
}

export const monthName = (m: number) => MONTHS[m - 1];

/** Importo come appare nella riga: spesa "20,00 €", entrata "+20,00 €", saldo "= 2.340,00 €", stime con "≈". */
export function formatLineAmount(
  kind: 'expense' | 'income' | 'balance' | 'note',
  cents: number,
  isEstimate: boolean,
  range: [number, number] | null,
): string {
  if (kind === 'balance') return `= ${isEstimate ? '≈ ' : ''}${formatNumber(cents, isEstimate)} €`;
  const sign = kind === 'income' ? '+' : '';
  const body = range
    ? `${formatNumber(range[0], true)}–${formatNumber(range[1], true)}`
    : formatNumber(Math.abs(cents), isEstimate);
  return `${isEstimate ? '≈ ' : ''}${sign}${body} €`;
}

const SHORT_MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export const shortMonthName = (m: number) => SHORT_MONTHS[m - 1];

/** Importo compatto per il calendario: 1234,56 € → "1.235 €" */
export const formatRoundEuro = (cents: number) => `${formatNumber(Math.round(cents / 100) * 100, true)} €`;
