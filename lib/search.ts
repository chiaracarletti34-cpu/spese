// Cerca nelle note di tutti i mesi: nome, categoria e testo della riga. Maiuscole e accenti non contano.
import { stripMarks } from './rich';
import { tagLabel } from './tags';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface Searchable {
  raw: string;
  description: string;
  tag: string | null;
  date: string;
}

/** Righe che contengono tutte le parole cercate, raggruppate per mese ("2026-12") nell'ordine in cui arrivano. */
export function searchLines<L extends Searchable>(lines: L[], query: string): { ym: string; data: L[] }[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: { ym: string; data: L[] }[] = [];
  for (const l of lines) {
    const text = plain(`${stripMarks(l.raw)} ${l.description} ${l.tag ? tagLabel(l.tag) : ''}`);
    if (!words.every((w) => text.includes(w))) continue;
    const ym = l.date.slice(0, 7);
    if (out[out.length - 1]?.ym !== ym) out.push({ ym, data: [] });
    out[out.length - 1].data.push(l);
  }
  return out;
}
