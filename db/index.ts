// Database locale: le righe di ogni pagina del mese.
import { openDatabaseSync } from 'expo-sqlite';
import type { MonthRef } from '../lib/parser';
import { occurrences, type SeriesRule, type Unit } from '../lib/series';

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
  /** Spesa fissa a cui appartiene (la prima riga o una sua ripetizione); null = riga normale. */
  seriesId: number | null;
}

interface Row { id: number; month: string; pos: number; text: string; written: string; series_id: number | null }
const toLine = (r: Row): Line => ({
  id: r.id, month: r.month, pos: r.pos, text: r.text, written: r.written, seriesId: r.series_id,
});

export function initDb() {
  const v = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (v < 1) {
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
  if (v < 2) {
    // v2: spese fisse. "series" = la regola (testo, ogni quanto, da quando); "series_log" = le volte già messe
    // nella pagina, così una ripetizione cancellata non ricompare.
    db.execSync(`
      ALTER TABLE lines ADD COLUMN series_id INTEGER;
      CREATE TABLE IF NOT EXISTS series (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        root_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        every INTEGER NOT NULL,
        unit TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_month TEXT
      );
      CREATE TABLE IF NOT EXISTS series_log (
        series_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        PRIMARY KEY (series_id, date)
      );
      PRAGMA user_version = 2;
    `);
  }
  if (v < 3) {
    db.execSync(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      PRAGMA user_version = 3;
    `);
  }
  if (v < 4) {
    // repeat_manual = la ripetizione l'ha scelta il menu del ↻: le parole "ogni mese"… nel testo non la cambiano più.
    db.execSync(`
      ALTER TABLE lines ADD COLUMN repeat_manual INTEGER NOT NULL DEFAULT 0;
      PRAGMA user_version = 4;
    `);
  }
}

/** Valore salvato (impostazioni semplici); null = mai salvato. */
export function getMeta(key: string): string | null {
  return db.getFirstSync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)?.value ?? null;
}

export function setMeta(key: string, value: string) {
  db.runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}

/** Saldo sul conto scritto dall'utente, in centesimi; null = mai scritto. */
export function getBalance(): number | null {
  const r = db.getFirstSync<{ value: string }>("SELECT value FROM meta WHERE key = 'balance'");
  return r ? Number(r.value) : null;
}

/** Salva il saldo (null = cancella). */
export function setBalance(cents: number | null) {
  if (cents === null) db.runSync("DELETE FROM meta WHERE key = 'balance'");
  else db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('balance', ?)", String(cents));
}

export const monthKey = (v: MonthRef) => `${v.y}-${String(v.m).padStart(2, '0')}`;

export function getLines(month: string): Line[] {
  return db.getAllSync<Row>('SELECT * FROM lines WHERE month = ? ORDER BY pos, id', month).map(toLine);
}

/** Nuova riga in posizione `pos`: le righe da lì in poi scendono di uno. */
export function insertLine(month: string, pos: number, text: string, written: string): Line {
  let id = 0;
  db.withTransactionSync(() => {
    db.runSync('UPDATE lines SET pos = pos + 1 WHERE month = ? AND pos >= ?', month, pos);
    id = db.runSync('INSERT INTO lines (month, pos, text, written) VALUES (?, ?, ?, ?)', month, pos, text, written)
      .lastInsertRowId;
  });
  return { id, month, pos, text, written, seriesId: null };
}

/** Nuovo ordine delle righe di una pagina (dopo uno spostamento). */
export function setOrder(month: string, ids: number[]) {
  db.withTransactionSync(() => {
    ids.forEach((id, pos) => db.runSync('UPDATE lines SET pos = ? WHERE id = ? AND month = ?', pos, id, month));
  });
}

export function updateLineText(id: number, text: string, written: string) {
  db.runSync('UPDATE lines SET text = ?, written = ? WHERE id = ?', text, written, id);
}

/** Le ripetizioni tengono il loro giorno: modificandole non cambia "written". */
export function updateSeriesCopyText(id: number, text: string) {
  db.runSync('UPDATE lines SET text = ? WHERE id = ?', text, id);
}

/** Toglie una riga e chiude il buco nella pagina (da usare dentro una transazione). */
function removeRow(id: number) {
  const row = db.getFirstSync<{ month: string; pos: number }>('SELECT month, pos FROM lines WHERE id = ?', id);
  db.runSync('DELETE FROM lines WHERE id = ?', id);
  if (row) db.runSync('UPDATE lines SET pos = pos - 1 WHERE month = ? AND pos > ?', row.month, row.pos);
}

/** Elimina una riga. Se è la prima di una spesa fissa, la spesa smette di ripetersi (le volte passate restano). */
export function deleteLine(id: number, today: string) {
  db.withTransactionSync(() => {
    const s = db.getFirstSync<{ id: number }>('SELECT id FROM series WHERE root_id = ? AND end_month IS NULL', id);
    if (s) stopSeriesRow(s.id, id, today);
    removeRow(id);
  });
}

/** Ferma una spesa fissa: niente più ripetizioni, tolte quelle future non ancora arrivate. */
function stopSeriesRow(seriesId: number, rootId: number, today: string) {
  dropFutureCopies(seriesId, rootId, today);
  db.runSync("UPDATE series SET end_month = ? WHERE id = ?", today.slice(0, 7), seriesId);
}

// ---------- Spese fisse ----------

interface SeriesRow { id: number; root_id: number; text: string; every: number; unit: string; start_date: string; end_month: string | null }

/** Cosa dice la riga sulla ripetizione (dal parser). */
export interface RepeatInfo { recurring: boolean; every: number; unit: Unit; date: string }

/** Ripetizioni future non ancora arrivate: si tolgono e si rifanno quando la regola cambia. */
function dropFutureCopies(seriesId: number, rootId: number, today: string) {
  for (const r of db.getAllSync<{ id: number; written: string }>(
    'SELECT id, written FROM lines WHERE series_id = ? AND id <> ? AND written > ?', seriesId, rootId, today,
  )) {
    removeRow(r.id);
    db.runSync('DELETE FROM series_log WHERE series_id = ? AND date = ?', seriesId, r.written);
  }
}

/**
 * Dopo aver scritto una riga normale (non una ripetizione): se dice "ogni mese"… diventa una spesa fissa;
 * se lo era e ora non lo dice più, smette. Le ripetizioni di altri mesi si scrivono e si cambiano da sole.
 */
export function syncSeries(line: Line, info: RepeatInfo, today: string) {
  const s = line.seriesId === null ? null : db.getFirstSync<SeriesRow>('SELECT * FROM series WHERE id = ?', line.seriesId);
  if (s && (s.root_id !== line.id || s.end_month !== null)) return; // ripetizione (cambia solo lei) o fissa già fermata
  const manual = db.getFirstSync<{ m: number }>('SELECT repeat_manual AS m FROM lines WHERE id = ?', line.id)?.m === 1;
  if (manual && info.recurring) {
    // Ripetizione scelta dal menu: dal testo prendo solo testo e giorno.
    if (!s) return;
    db.withTransactionSync(() => {
      dropFutureCopies(s.id, line.id, today);
      db.runSync('UPDATE series SET text = ?, start_date = ? WHERE id = ?', line.text, info.date, s.id);
      prelog(s.id, { startDate: info.date, every: s.every, unit: toUnit(s.unit) }, today);
    });
    return;
  }
  // Tolte le parole "ogni…": da qui in poi il testo torna a decidere.
  if (manual) db.runSync('UPDATE lines SET repeat_manual = 0 WHERE id = ?', line.id);
  db.withTransactionSync(() => {
    if (!s) {
      if (!info.recurring) return;
      const id = db.runSync(
        'INSERT INTO series (root_id, text, every, unit, start_date) VALUES (?, ?, ?, ?, ?)',
        line.id, line.text, info.every, info.unit, info.date,
      ).lastInsertRowId;
      db.runSync('UPDATE lines SET series_id = ? WHERE id = ?', id, line.id);
      return;
    }
    if (!info.recurring) {
      // Non si ripete più: la riga resta normale, le ripetizioni già passate restano anche loro.
      stopSeriesRow(s.id, line.id, today);
      db.runSync('UPDATE lines SET series_id = NULL WHERE id = ?', line.id);
      return;
    }
    dropFutureCopies(s.id, line.id, today);
    db.runSync('UPDATE series SET text = ?, every = ?, unit = ?, start_date = ? WHERE id = ?',
      line.text, info.every, info.unit, info.date, s.id);
    prelog(s.id, { startDate: info.date, every: info.every, unit: info.unit }, today);
  });
}

const toUnit = (u: string): Unit => (u === 'week' ? 'week' : 'month');

/** Segna come già fatte le volte fino a oggi della regola: cambiandola non spuntano ripetizioni nel passato. */
function prelog(seriesId: number, rule: SeriesRule, today: string) {
  for (const d of occurrences(rule, today.slice(0, 7))) {
    if (d <= today) db.runSync('INSERT OR IGNORE INTO series_log (series_id, date) VALUES (?, ?)', seriesId, d);
  }
}

/** Come si ripete una spesa fissa; active = false se è stata fermata. */
export interface SeriesInfo { every: number; unit: Unit; active: boolean }

export function getSeriesInfo(seriesId: number): SeriesInfo | null {
  const s = db.getFirstSync<SeriesRow>('SELECT * FROM series WHERE id = ?', seriesId);
  return s ? { every: s.every, unit: toUnit(s.unit), active: s.end_month === null } : null;
}

/** Menu del ↻: nuova regola (riparte anche se era fermata). Le ripetizioni future si rifanno. */
export function setSeriesRule(seriesId: number, every: number, unit: Unit, today: string) {
  const s = db.getFirstSync<SeriesRow>('SELECT * FROM series WHERE id = ?', seriesId);
  if (!s) return;
  db.withTransactionSync(() => {
    dropFutureCopies(s.id, s.root_id, today);
    db.runSync('UPDATE series SET every = ?, unit = ?, end_month = NULL WHERE id = ?', every, unit, s.id);
    db.runSync('UPDATE lines SET repeat_manual = 1, series_id = ? WHERE id = ?', s.id, s.root_id);
    prelog(s.id, { startDate: s.start_date, every, unit }, today);
  });
}

/**
 * Menu del ↻: "Ferma" = niente più ripetizioni da oggi, le righe restano fisse (↻);
 * "Non si ripete" (keepFixed = false) = la prima riga torna normale, senza ↻.
 */
export function stopSeries(seriesId: number, today: string, keepFixed: boolean) {
  const s = db.getFirstSync<SeriesRow>('SELECT * FROM series WHERE id = ?', seriesId);
  if (!s) return;
  db.withTransactionSync(() => {
    stopSeriesRow(s.id, s.root_id, today);
    db.runSync('UPDATE lines SET repeat_manual = 1 WHERE id = ?', s.root_id);
    if (!keepFixed) db.runSync('UPDATE lines SET series_id = NULL WHERE id = ?', s.root_id);
  });
}

/** Mette nelle pagine le ripetizioni delle spese fisse fino al mese upTo (compreso), in cima alla pagina. */
export function ensureSeries(upTo: string) {
  db.withTransactionSync(() => {
    for (const s of db.getAllSync<SeriesRow>('SELECT * FROM series WHERE end_month IS NULL')) {
      const done = new Set(db.getAllSync<{ date: string }>('SELECT date FROM series_log WHERE series_id = ?', s.id).map((r) => r.date));
      for (const date of occurrences({ startDate: s.start_date, every: s.every, unit: toUnit(s.unit) }, upTo)) {
        if (done.has(date)) continue;
        const month = date.slice(0, 7);
        db.runSync('UPDATE lines SET pos = pos + 1 WHERE month = ?', month);
        db.runSync('INSERT INTO lines (month, pos, text, written, series_id) VALUES (?, 0, ?, ?, ?)', month, s.text, date, s.id);
        db.runSync('INSERT INTO series_log (series_id, date) VALUES (?, ?)', s.id, date);
      }
    }
  });
}
