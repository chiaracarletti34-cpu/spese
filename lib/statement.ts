// Estratto conto del mese o dell'anno: la pagina che diventa un PDF. Funzione pura, testabile senza telefono.
// Il saldo del conto non c'è mai.
import { formatEuro, formatNumber, formatShortDate, monthName } from './format';
import { monthBalance, type MonthBalanceData } from './monthBalance';
import { tagLabel } from './tags';

export interface StatementLine {
  description: string;
  kind: 'expense' | 'income' | 'balance' | 'note';
  amountCents: number | null; // spesa positiva, entrata negativa
  isEstimate: boolean;
  date: string;
  tag: string | null;
  status: 'done' | 'planned';
  recurringId: number | null;
  inForecast: boolean;
  /** Fissa senza giorno: la data non si scrive. */
  noDate?: boolean;
}

export interface StatementMonth { m: number; lines: StatementLine[] }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const approx = (on: boolean) => (on ? '≈ ' : '');

/** Solo i soldi che contano, dal primo all'ultimo giorno (le fisse senza giorno in cima). */
const movements = (lines: StatementLine[]) =>
  lines
    .filter((l) => (l.kind === 'expense' || l.kind === 'income') && l.amountCents !== null && l.inForecast)
    .map((l, i) => ({ l, i, day: l.noDate ? '' : l.date }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.i - b.i))
    .map((x) => x.l);

const summary = (d: MonthBalanceData) => `
<table class="sum"><tr>
<td>Entrate<b class="in">${formatEuro(d.inc)}</b></td>
<td>Uscite<b>${approx(d.approx)}${formatEuro(d.out)}</b></td>
<td>${d.net >= 0 ? 'Avanzo' : 'Disavanzo'}<b class="${d.net >= 0 ? 'in' : 'out'}">${approx(d.approx)}${formatEuro(Math.abs(d.net))}</b></td>
</tr></table>`;

function movementsTable(lines: StatementLine[], d: MonthBalanceData): string {
  const rows = lines.map((l) => {
    const income = l.kind === 'income';
    const amount = `${approx(l.isEstimate)}${formatNumber(Math.abs(l.amountCents!))}`;
    const planned = l.status === 'planned' ? ' <i>prevista</i>' : '';
    return `<tr><td>${l.noDate ? '' : formatShortDate(l.date)}</td><td>${esc(l.description || (income ? 'entrata' : 'spesa'))}${planned}</td>`
      + `<td class="cat">${l.tag ? esc(tagLabel(l.tag)) : l.recurringId !== null ? 'Fisse' : ''}</td>`
      + `<td class="n">${income ? '' : amount}</td><td class="n in">${income ? amount : ''}</td></tr>`;
  });
  return `<table class="list"><thead><tr><th>Data</th><th>Descrizione</th><th>Categoria</th><th class="n">Uscite €</th><th class="n">Entrate €</th></tr></thead>
<tbody>${rows.join('\n')}
<tr class="tot"><td></td><td>Totale</td><td></td><td class="n">${approx(d.approx)}${formatNumber(d.out)}</td><td class="n in">${d.inc ? formatNumber(d.inc) : ''}</td></tr></tbody></table>`;
}

function categories(d: MonthBalanceData): string {
  if (!d.tags.some((t) => t.tag !== null)) return '';
  return `<h2>Uscite per categoria</h2><table class="list"><tbody>${d.tags
    .map((t) => `<tr><td>${t.tag ? esc(tagLabel(t.tag)) : 'Senza categoria'}</td><td class="n">${formatEuro(t.spent)}</td><td class="n pct">${Math.round((t.spent / d.out) * 100)}%</td></tr>`)
    .join('\n')}</tbody></table>`;
}

const STYLE = `
@page { size: A4; margin: 16mm 14mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, Roboto, 'Segoe UI', Helvetica, Arial, sans-serif; font-size: 11px; color: #1c1c1e; }
.app { color: #8e8e93; font-size: 11px; }
h1 { font-size: 24px; margin: 2px 0 14px; }
h2 { font-size: 14px; margin: 22px 0 6px; page-break-after: avoid; }
table { width: 100%; border-collapse: collapse; }
.sum td { width: 33%; padding: 10px 12px; background: #f2f2f7; border-right: 6px solid #fff; color: #6c6c70; }
.sum td:last-child { border-right: 0; }
.sum b { display: block; margin-top: 3px; font-size: 16px; color: #1c1c1e; }
.list tr { page-break-inside: avoid; }
.list th { text-align: left; font-weight: 600; color: #6c6c70; border-bottom: 1px solid #1c1c1e; padding: 5px 6px; }
.list td { border-bottom: 1px solid #e5e5ea; padding: 5px 6px; vertical-align: top; }
.list .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.list .pct { width: 48px; }
.cat, .pct, i { color: #6c6c70; }
i { font-size: 10px; }
.tot td { font-weight: 700; border-bottom: 0; border-top: 1px solid #1c1c1e; }
b.in, .in { color: #248a3d !important; }
b.out { color: #d70015 !important; }
p { color: #6c6c70; margin: 14px 0 0; }`;

const page = (title: string, body: string, lines: StatementLine[]) => {
  const notes = [
    lines.some((l) => l.status === 'planned') && 'prevista = non ancora avvenuta.',
    lines.some((l) => l.isEstimate) && '≈ = importo stimato.',
  ].filter(Boolean).join(' ');
  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${STYLE}</style></head>
<body><div class="app">Spicci · Estratto conto</div><h1>${title}</h1>${body}${notes ? `<p>${notes}</p>` : ''}</body></html>`;
};

export function monthStatement(y: number, { m, lines }: StatementMonth): string {
  const rows = movements(lines);
  const d = monthBalance(rows);
  const body = rows.length ? `<h2>Movimenti</h2>${movementsTable(rows, d)}${categories(d)}` : '<p>Nessun movimento.</p>';
  return page(`${cap(monthName(m))} ${y}`, summary(d) + body, rows);
}

/** L'anno: riepilogo mese per mese, categorie, poi tutti i movimenti. */
export function yearStatement(y: number, all: StatementMonth[]): string {
  const months = all.map(({ m, lines }) => ({ m, rows: movements(lines) })).filter((x) => x.rows.length)
    .map((x) => ({ ...x, d: monthBalance(x.rows) }));
  const rows = months.flatMap((x) => x.rows);
  const d = monthBalance(rows);
  if (!months.length) return page(`Anno ${y}`, `${summary(d)}<p>Nessun movimento.</p>`, rows);
  const table = `<h2>Mese per mese</h2><table class="list"><thead><tr><th>Mese</th><th class="n">Uscite €</th><th class="n">Entrate €</th><th class="n">Netto €</th></tr></thead><tbody>${months
    .map((x) => `<tr><td>${cap(monthName(x.m))}</td><td class="n">${approx(x.d.approx)}${formatNumber(x.d.out)}</td><td class="n in">${x.d.inc ? formatNumber(x.d.inc) : ''}</td><td class="n">${x.d.net > 0 ? '+' : x.d.net < 0 ? '−' : ''}${formatNumber(Math.abs(x.d.net))}</td></tr>`)
    .join('\n')}</tbody></table>`;
  const detail = months.map((x) => `<h2>${cap(monthName(x.m))}</h2>${movementsTable(x.rows, x.d)}`).join('\n');
  return page(`Anno ${y}`, summary(d) + table + categories(d) + detail, rows);
}
