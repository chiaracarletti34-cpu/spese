// Copia dei dati: tutto l'archivio in un testo (JSON), e ritorno.
import * as SQLite from 'expo-sqlite';
import { isoDate } from '../lib/dates';

const db = SQLite.openDatabaseSync('spese.db');
const APP = 'spicci';

type Cell = string | number | null;
type AnyRow = Record<string, Cell>;
export interface Backup {
  app: typeof APP;
  version: number; // versione dell'archivio (user_version)
  savedAt: string; // ISO completo
  tables: Record<string, AnyRow[]>;
}

const version = () => db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
const tableNames = () =>
  db.getAllSync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
const columns = (table: string) => new Set(db.getAllSync<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name));

/** Quante voci scritte (senza spazi vuoti e saldo). */
const written = (rows: AnyRow[]) => rows.filter((r) => r.kind !== 'balance' && String(r.raw ?? '').trim() !== '').length;
export const backupInfo = (b: Backup) => ({ day: isoDate(new Date(b.savedAt)), count: written(b.tables.lines) });
export const currentCount = () => written(db.getAllSync<AnyRow>('SELECT kind, raw FROM lines'));

export function makeBackup(now: Date): string {
  const tables = Object.fromEntries(tableNames().map((t) => [t, db.getAllSync<AnyRow>(`SELECT * FROM ${t} ORDER BY rowid`)]));
  // Gli avvisi appartengono a questo telefono: chi rimette la copia li riprogramma
  tables.lines = tables.lines.map((l) => ({ ...l, notification_id: null }));
  const b: Backup = { app: APP, version: version(), savedAt: now.toISOString(), tables };
  return JSON.stringify(b);
}

/** Legge un file scelto. 'newer' = fatto da una versione più nuova dell'app; null = non è una copia. */
export function readBackup(text: string): Backup | 'newer' | null {
  let b: Backup;
  try {
    b = JSON.parse(text) as Backup;
  } catch {
    return null;
  }
  const isRow = (r: unknown) =>
    typeof r === 'object' && r !== null && !Array.isArray(r) && Object.values(r).every((c) => c === null || typeof c === 'string' || typeof c === 'number');
  const ok = b?.app === APP && Number.isInteger(b.version) && !Number.isNaN(Date.parse(b.savedAt))
    && typeof b.tables === 'object' && b.tables !== null && Array.isArray(b.tables.lines)
    && Object.values(b.tables).every((rows) => Array.isArray(rows) && rows.every(isRow));
  if (!ok) return null;
  return b.version > version() ? 'newer' : b;
}

/** Sostituisce tutto con la copia. Se qualcosa va storto resta tutto com'era. */
export function restoreBackup(b: Backup) {
  db.withTransactionSync(() => {
    for (const t of tableNames()) {
      db.runSync(`DELETE FROM ${t}`);
      const known = columns(t); // solo tabelle e colonne dell'app: il file non decide altro
      for (const r of b.tables[t] ?? []) {
        const cols = Object.keys(r).filter((c) => known.has(c));
        db.runSync(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => r[c]));
      }
    }
  });
}
