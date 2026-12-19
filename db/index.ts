// Database locale: le righe di ogni pagina del mese.
import { openDatabaseSync } from 'expo-sqlite';
import type { MonthRef } from '../lib/parser';

// File nuovo: i dati della vecchia versione restano dove sono, non vengono toccati.
const db = openDatabaseSync('spese-v2.db');

export interface Line {
  id: number;
  /** Mese della pagina, "YYYY-MM". */
  month: string;
  pos: number;
  text: string;
  /** Giorno in cui la riga è stata scritta (YYYY-MM-DD): serve per leggere "domani", "sabato"… sempre allo stesso modo. */
  written: string;
}

export function initDb() {
  db.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      pos INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      written TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS lines_month ON lines(month, pos);
  `);
}

export const monthKey = (v: MonthRef) => `${v.y}-${String(v.m).padStart(2, '0')}`;

export function getLines(month: string): Line[] {
  return db.getAllSync<Line>('SELECT * FROM lines WHERE month = ? ORDER BY pos, id', month);
}

/** Nuova riga in posizione `pos`: le righe da lì in poi scendono di uno. */
export function insertLine(month: string, pos: number, text: string, written: string): Line {
  let id = 0;
  db.withTransactionSync(() => {
    db.runSync('UPDATE lines SET pos = pos + 1 WHERE month = ? AND pos >= ?', month, pos);
    id = db.runSync('INSERT INTO lines (month, pos, text, written) VALUES (?, ?, ?, ?)', month, pos, text, written)
      .lastInsertRowId;
  });
  return { id, month, pos, text, written };
}

export function updateLineText(id: number, text: string, written: string) {
  db.runSync('UPDATE lines SET text = ?, written = ? WHERE id = ?', text, written, id);
}

export function deleteLine(id: number) {
  db.withTransactionSync(() => {
    const row = db.getFirstSync<{ month: string; pos: number }>('SELECT month, pos FROM lines WHERE id = ?', id);
    db.runSync('DELETE FROM lines WHERE id = ?', id);
    if (row) db.runSync('UPDATE lines SET pos = pos - 1 WHERE month = ? AND pos > ?', row.month, row.pos);
  });
}
