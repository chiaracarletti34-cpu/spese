// Voci del menu del ↻, come in Calendario.
import type { Unit } from './series';

export interface RepeatRule { every: number; unit: Unit }

export const REPEAT_CHOICES: { label: string; rule: RepeatRule }[] = [
  { label: 'Ogni settimana', rule: { every: 1, unit: 'week' } },
  { label: 'Ogni 2 settimane', rule: { every: 2, unit: 'week' } },
  { label: 'Ogni mese', rule: { every: 1, unit: 'month' } },
  { label: 'Ogni 3 mesi', rule: { every: 3, unit: 'month' } },
  { label: 'Ogni 6 mesi', rule: { every: 6, unit: 'month' } },
  { label: 'Ogni anno', rule: { every: 12, unit: 'month' } },
];

/** Voce fissa del menu che corrisponde alla regola; -1 = personalizzata. */
export const choiceIndex = (r: RepeatRule) =>
  REPEAT_CHOICES.findIndex((c) => c.rule.every === r.every && c.rule.unit === r.unit);

/** "Ogni 4 mesi", "Ogni 2 anni", "Ogni 3 settimane". */
export function ruleLabel(r: RepeatRule): string {
  const i = choiceIndex(r);
  if (i >= 0) return REPEAT_CHOICES[i].label;
  if (r.unit === 'week') return `Ogni ${r.every} settimane`;
  if (r.every % 12 === 0) return r.every === 12 ? 'Ogni anno' : `Ogni ${r.every / 12} anni`;
  return `Ogni ${r.every} mesi`;
}

export type CustomUnit = 'week' | 'month' | 'year';

/** Personalizza: "ogni N settimane / mesi / anni" → regola; null se N non è un numero da 1 a 99. */
export function customRule(n: string, unit: CustomUnit): RepeatRule | null {
  const every = Number(n.trim());
  if (!Number.isInteger(every) || every < 1 || every > 99) return null;
  if (unit === 'week') return { every, unit: 'week' };
  return { every: unit === 'year' ? every * 12 : every, unit: 'month' };
}
