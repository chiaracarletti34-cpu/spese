// Impostazioni salvate sul telefono, lette da qualunque schermata.
import { useSyncExternalStore } from 'react';
import { getSetting, setSetting } from '../db';
import { DEFAULT_REMINDERS, type ReminderConfig } from './reminder';

let bold: boolean | null = null;
const listeners = new Set<() => void>();

function readBold(): boolean {
  if (bold === null) bold = getSetting('bold') === '1';
  return bold;
}

export function setBold(v: boolean) {
  bold = v;
  setSetting('bold', v ? '1' : '0');
  listeners.forEach((l) => l());
}

/** Ho rimesso una copia dei dati: rileggo le impostazioni. */
export function rereadSettings() {
  bold = null;
  listeners.forEach((l) => l());
}

/** true = tutto il testo delle righe in grassetto. */
export function useBold(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readBold,
  );
}

/** Quando arrivano i promemoria (giorni prima e ora). */
export function getReminderConfig(): ReminderConfig {
  try {
    const raw = getSetting('reminders');
    if (!raw) return DEFAULT_REMINDERS;
    const c = JSON.parse(raw) as ReminderConfig;
    if (!Array.isArray(c.days) || typeof c.hour !== 'number') return DEFAULT_REMINDERS;
    const days = c.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 30);
    // una sola notifica per spesa; "before" = minuti prima (formato nuovo), altrimenti dai giorni (vecchio)
    const before = c.before !== undefined ? c.before : days.length ? Math.max(...days) * 1440 : null;
    return { days: days.length ? [Math.max(...days)] : [], hour: Math.min(23, Math.max(0, Math.round(c.hour))), before };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export function setReminderConfig(c: ReminderConfig) {
  setSetting('reminders', JSON.stringify(c));
}
