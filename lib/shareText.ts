// Il mese come testo da mandare a qualcuno. Il saldo del conto non c'è mai.
import { formatEuro, formatLineAmount, formatMonth, formatShortDate } from './format';
import type { MonthRef } from './parser';
import { withoutTag } from './reorder';
import { stripMarks } from './rich';
import { groupLines, tagLabel } from './tags';
import { monthTotals } from './totals';

export interface ShareLine {
  id: number;
  raw: string;
  description: string;
  kind: 'expense' | 'income' | 'balance' | 'note';
  amountCents: number | null;
  isEstimate: boolean;
  rangeCents: [number, number] | null;
  date: string;
  tag: string | null;
  status: 'done' | 'planned';
  recurringId: number | null;
  inForecast: boolean;
  pos?: number | null;
  /** Fissa senza giorno: la data non si scrive. */
  noDate?: boolean;
}

/** Stesso ordine della nota: fisse, voci libere, categorie. Fuori le righe "non contare" e gli spazi. */
export function monthText(month: MonthRef, all: ShareLine[]): string {
  const lines = all.filter((l) => l.kind !== 'balance' && l.inForecast && l.raw.trim() !== '');
  const blocks: string[][] = [[]];
  let under: string | null = null; // titolo sopra: "" = fisse
  const open = (title: string | null, key: string | null) => {
    blocks.push(title ? [title] : []);
    under = key;
  };
  for (const it of groupLines(lines, new Set())) {
    if (it.type === 'fixedHeader') open('FISSE', '');
    else if (it.type === 'header') open(tagLabel(it.tag).toUpperCase(), it.tag);
    else {
      const l = it.line;
      const key = l.recurringId !== null ? '' : l.tag;
      if (key !== under) open(null, key);
      const name = l.kind === 'note' && l.recurringId === null ? stripMarks(withoutTag(l.raw, l.tag)) : l.description || 'spesa';
      const amount = l.amountCents === null ? '' : ` ${formatLineAmount(l.kind, l.amountCents, l.isEstimate, l.rangeCents)}`;
      const date = l.status === 'planned' && !l.noDate ? ` (${formatShortDate(l.date)})` : '';
      blocks[blocks.length - 1].push(`${name}${amount}${date}`);
    }
  }
  const t = monthTotals(lines);
  const due = t.planned + t.fixedDue;
  const approxDue = lines.some((l) => l.status === 'planned' && l.kind === 'expense' && l.isEstimate);
  blocks.push([
    `Speso ${t.spentHasEstimate ? '≈ ' : ''}${formatEuro(t.spent)}`,
    ...(due ? [`Da spendere ${approxDue ? '≈ ' : ''}${formatEuro(due)}`] : []),
  ]);
  return [formatMonth(month.y, month.m, -1), ...blocks.filter((b) => b.length).map((b) => b.join('\n'))].join('\n\n');
}
