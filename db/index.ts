// Schema e query. Tutto locale, nessun server.
import * as SQLite from 'expo-sqlite';
import type { ParsedLine } from '../lib/parser';
import { monthBounds, todayIso } from '../lib/dates';
import type { Movement } from '../lib/balance';
import { NO_DAY, byDate, instanceDate, instanceRaw, ruleOccurrences, ymOf, type Unit } from '../lib/recurring';
import { followsTitle, type TagTitle } from '../lib/tagTitle';
import type { MonthRef } from '../lib/parser';

/** "planned" = spesa prevista non ancora segnata come fatta; "done" = fatta (o nota). */
export type Status = 'done' | 'planned';

export interface Line {
  id: number;
  raw: string;
  kind: ParsedLine['kind'];
  description: string;
  amountCents: number | null;
  isEstimate: boolean;
  rangeCents: [number, number] | null;
  date: string;
  status: Status;
  notificationId: string | null;
  createdAt: string; // ISO completo
  tag: string | null; // categoria, senza "#"
  inForecast: boolean; // conta nella previsione del conto
  recurringId: number | null; // generata da una spesa fissa
  /** Stile del testo: lettere b (grassetto), i (corsivo), s (barrato). */
  style?: string;
  /** Promemoria solo per questa riga (JSON di ReminderConfig); null = quelli generali. */
  reminder?: string | null;
  /** Pallino come in Note: null = nessuno, 0 = vuoto, 1 = spuntato. */
  checkbox?: number | null;
  /** Posto scelto a mano nel mese; null = ordine per data. */
  pos?: number | null;
  /** Giorno scelto a mano dal calendario: non segue più la data della categoria. */
  ownDate?: boolean;
  /** Stima "30-50", cosa conto: 0 non scelto, 1 la più bassa, 2 la media, 3 la più alta (lib/estimate.ts). */
  low?: number;
}

interface Row {
  id: number; raw: string; kind: string; description: string;
  amount_cents: number | null; is_estimate: number;
  range_lo: number | null; range_hi: number | null;
  date: string; status: string; notification_id: string | null; created_at: string;
  tag: string | null;
  in_forecast: number;
  recurring_id: number | null;
  style?: string | null;
  reminder?: string | null;
  checkbox?: number | null;
  pos?: number | null;
  own_date?: number | null;
  low?: number | null;
}

const db = SQLite.openDatabaseSync('spese.db');

// La 15 è stata usata per una prova poi tolta: dalla 14 si passa alla 16.
const SCHEMA_VERSION = 20;

export function initDb() {
  const v = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (v < 1) {
    db.execSync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS lines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        raw TEXT NOT NULL,
        kind TEXT NOT NULL,
        description TEXT NOT NULL,
        amount_cents INTEGER,
        is_estimate INTEGER NOT NULL DEFAULT 0,
        range_lo INTEGER,
        range_hi INTEGER,
        date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'done',
        notification_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_lines_date ON lines(date);
    `);
  }
  if (v < 2) {
    // v2: categoria ("#spesa"). Le righe già salvate restano senza categoria.
    db.execSync('ALTER TABLE lines ADD COLUMN tag TEXT;');
  }
  if (v < 3) {
    // v3: colori scelti per le categorie
    db.execSync('CREATE TABLE IF NOT EXISTS tag_colors (tag TEXT PRIMARY KEY, color TEXT NOT NULL);');
  }
  if (v < 4) {
    // v4: posso togliere una prevista dalla previsione del conto (resta in elenco e nei totali)
    db.execSync('ALTER TABLE lines ADD COLUMN in_forecast INTEGER NOT NULL DEFAULT 1;');
  }
  if (v < 5) {
    // v5: spese fisse. "recurring" = la regola; "recurring_log" = i mesi già generati (così una riga cancellata non ricompare).
    db.execSync(`
      CREATE TABLE IF NOT EXISTS recurring (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        raw TEXT NOT NULL,
        kind TEXT NOT NULL,
        description TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        is_estimate INTEGER NOT NULL DEFAULT 0,
        range_lo INTEGER,
        range_hi INTEGER,
        tag TEXT,
        day INTEGER NOT NULL,
        start_ym TEXT NOT NULL,
        end_ym TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS recurring_log (
        recurring_id INTEGER NOT NULL,
        ym TEXT NOT NULL,
        PRIMARY KEY (recurring_id, ym)
      );
      ALTER TABLE lines ADD COLUMN recurring_id INTEGER;
    `);
  }
  if (v < 6) {
    // v6: lista "Da comprare", separata dalle spese (niente prezzi, niente totali)
    db.execSync(`
      CREATE TABLE IF NOT EXISTS shopping (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `);
  }
  if (v < 7) {
    // v7: impostazioni (per ora solo il grassetto)
    db.execSync('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  }
  if (v < 8) {
    // v8: frequenza delle spese fisse (1 = ogni mese, 3 = ogni 3 mesi, 12 = ogni anno)
    db.execSync('ALTER TABLE recurring ADD COLUMN every INTEGER NOT NULL DEFAULT 1;');
  }
  if (v < 9) {
    // v9: ordine scelto a mano (frecce ↑ ↓); null = ordine per data
    db.execSync('ALTER TABLE lines ADD COLUMN pos INTEGER;');
  }
  if (v < 10) {
    // v10: stile del testo della riga (grassetto, corsivo, barrato)
    db.execSync("ALTER TABLE lines ADD COLUMN style TEXT NOT NULL DEFAULT '';");
  }
  if (v < 11) {
    // v11: grassetto & co. ora sono sulle singole parole (segni nel testo). Le righe con lo stile su tutta la riga
    // diventano segni intorno al testo, così restano come erano e si possono togliere con B / I / U / S.
    const MARK: Record<string, string> = { b: '**', i: '*', u: '__', s: '~~' };
    for (const r of db.getAllSync<{ id: number; raw: string; style: string }>("SELECT id, raw, style FROM lines WHERE style <> ''")) {
      let raw = r.raw;
      for (const k of ['s', 'u', 'i', 'b']) if (r.style.includes(k)) raw = `${MARK[k]}${raw}${MARK[k]}`;
      db.runSync("UPDATE lines SET raw = ?, style = '' WHERE id = ?", raw, r.id);
    }
  }
  if (v < 12) {
    // v12: promemoria personalizzati per singola spesa (e per ogni spesa fissa)
    db.execSync('ALTER TABLE lines ADD COLUMN reminder TEXT;');
    db.execSync('ALTER TABLE recurring ADD COLUMN reminder TEXT;');
  }
  if (v < 13) {
    // v13: pallino su qualsiasi riga, come le liste di Note (scorri a destra per metterlo o toglierlo)
    db.execSync('ALTER TABLE lines ADD COLUMN checkbox INTEGER;');
  }
  if (v < 14) {
    // v14: fisse settimanali (unit = 'week', start_date = primo giorno, poi ogni 7·every giorni)
    db.execSync("ALTER TABLE recurring ADD COLUMN unit TEXT NOT NULL DEFAULT 'month';");
    db.execSync('ALTER TABLE recurring ADD COLUMN start_date TEXT;');
  }
  if (v < 16) {
    // v16: titoli delle categorie scritti da soli ("#regali"), mese per mese, con la data se sono previsti ("#regali il 28")
    db.execSync('CREATE TABLE IF NOT EXISTS tag_titles (ym TEXT NOT NULL, tag TEXT NOT NULL, date TEXT, PRIMARY KEY (ym, tag));');
  }
  if (v < 17) {
    // v17: giorno scelto a mano su una voce: vince sulla data della categoria
    db.execSync('ALTER TABLE lines ADD COLUMN own_date INTEGER NOT NULL DEFAULT 0;');
  }
  if (v < 18) {
    // v18: stima bassa o alta riga per riga (prima era una scelta sola per tutto il mese: la porto sulle sue righe)
    db.execSync(`
      ALTER TABLE lines ADD COLUMN low INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE recurring ADD COLUMN low INTEGER NOT NULL DEFAULT 0;
      UPDATE lines SET low = 1 WHERE 'low:' || substr(date, 1, 7) IN (SELECT key FROM settings WHERE value = '1');
      DELETE FROM settings WHERE key LIKE 'low:%';
    `);
  }
  if (v < 19) {
    // v19: "Fisse" scritto da solo creava ogni mese un promemoria fisso senza nome, invisibile: lo tolgo
    db.execSync(`
      DELETE FROM lines WHERE recurring_id IN (SELECT id FROM recurring WHERE kind = 'note' AND TRIM(description) = '');
      DELETE FROM recurring_log WHERE recurring_id IN (SELECT id FROM recurring WHERE kind = 'note' AND TRIM(description) = '');
      DELETE FROM recurring WHERE kind = 'note' AND TRIM(description) = '';
    `);
  }
  if (v < 20) {
    // v20: eliminati di recente (la riga intera, com'era, e quando l'ho cancellata)
    db.execSync('CREATE TABLE IF NOT EXISTS trash (line_id INTEGER PRIMARY KEY, row TEXT NOT NULL, deleted_at TEXT NOT NULL);');
  }
  if (v < SCHEMA_VERSION) db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}

const toLine = (r: Row): Line => ({
  id: r.id,
  raw: r.raw,
  kind: r.kind as Line['kind'],
  description: r.description,
  amountCents: r.amount_cents,
  isEstimate: r.is_estimate === 1,
  rangeCents: r.range_lo !== null && r.range_hi !== null ? [r.range_lo, r.range_hi] : null,
  date: r.date,
  tag: r.tag,
  inForecast: r.in_forecast !== 0,
  recurringId: r.recurring_id,
  style: r.style ?? '',
  reminder: r.reminder ?? null,
  checkbox: r.checkbox ?? null,
  pos: r.pos ?? null,
  ownDate: r.own_date === 1,
  low: r.low ?? 0,
  status: r.status as Status,
  notificationId: r.notification_id,
  createdAt: r.created_at,
});

/** Righe di un mese, nell'ordine in cui sono state scritte (come una nota). */
export function listMonth(month: MonthRef): Line[] {
  const [from, to] = monthBounds(month);
  return db
    .getAllSync<Row>("SELECT * FROM lines WHERE date BETWEEN ? AND ? AND kind <> 'balance' ORDER BY pos IS NULL, pos, date, id", from, to)
    .map(toLine);
}

/** Tutte le righe scritte, di ogni mese, dalla più recente (per cercare). */
export function allLines(): Line[] {
  return db.getAllSync<Row>("SELECT * FROM lines WHERE kind <> 'balance' AND raw <> '' ORDER BY date DESC, id DESC").map(toLine);
}

export function getLine(id: number): Line | null {
  const r = db.getFirstSync<Row>('SELECT * FROM lines WHERE id = ?', id);
  return r ? toLine(r) : null;
}

const values = (p: ParsedLine) => [
  p.raw.trim(), p.kind, p.description, p.amountCents, p.isEstimate ? 1 : 0,
  p.rangeCents?.[0] ?? null, p.rangeCents?.[1] ?? null, p.date, p.tag,
];

export function insertLine(p: ParsedLine, status: Status): number {
  const res = db.runSync(
    `INSERT INTO lines (raw, kind, description, amount_cents, is_estimate, range_lo, range_hi, date, tag, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ...values(p), status, new Date().toISOString(),
  );
  return res.lastInsertRowId;
}

/** Riga vuota (uno spazio, come in Note): la data serve solo a sapere di che mese è. */
export function insertBlank(date: string, tag: string | null): number {
  const res = db.runSync(
    "INSERT INTO lines (raw, kind, description, date, tag, status, created_at) VALUES ('', 'note', '', ?, ?, 'done', ?)",
    date, tag, new Date().toISOString(),
  );
  return res.lastInsertRowId;
}

/** Ho scritto dentro una riga vuota: vale come scritta adesso ("domani" è domani, non il giorno dopo lo spazio). */
export function setCreatedAt(id: number, createdAt: string) {
  db.runSync('UPDATE lines SET created_at = ? WHERE id = ?', createdAt, id);
}

export function updateLine(id: number, p: ParsedLine, status: Status) {
  db.runSync(
    `UPDATE lines SET raw = ?, kind = ?, description = ?, amount_cents = ?, is_estimate = ?,
       range_lo = ?, range_hi = ?, date = ?, tag = ?, status = ? WHERE id = ?`,
    ...values(p), status, id,
  );
}

export function deleteLine(id: number) {
  db.runSync('DELETE FROM lines WHERE id = ?', id);
}

/** Rimette una riga eliminata con lo stesso id (per "Annulla"). */
export function restoreLine(l: Line) {
  db.runSync(
    `INSERT INTO lines (id, raw, kind, description, amount_cents, is_estimate, range_lo, range_hi, date, tag, status, notification_id, created_at, in_forecast, recurring_id, pos, own_date, low)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    l.id, l.raw, l.kind, l.description, l.amountCents, l.isEstimate ? 1 : 0,
    l.rangeCents?.[0] ?? null, l.rangeCents?.[1] ?? null, l.date, l.tag, l.status, l.notificationId, l.createdAt, l.inForecast ? 1 : 0, l.recurringId, l.pos ?? null, l.ownDate ? 1 : 0, l.low ?? 0,
  );
  if (l.style) setLineStyle(l.id, l.style);
}

/** Stile del testo di una riga: "b", "i", "s" in qualsiasi combinazione ("" = normale). */
export function setLineStyle(id: number, style: string) {
  db.runSync('UPDATE lines SET style = ? WHERE id = ?', style, id);
}

export function setNotificationId(id: number, notificationId: string | null) {
  db.runSync('UPDATE lines SET notification_id = ? WHERE id = ?', notificationId, id);
}

export function setStatus(id: number, status: Status) {
  db.runSync('UPDATE lines SET status = ? WHERE id = ?', status, id);
}

/** Cifra vera al posto della stima: l'importo diventa preciso e il testo della riga si aggiorna. */
export function setExactAmount(id: number, raw: string, cents: number) {
  db.runSync(
    'UPDATE lines SET raw = ?, amount_cents = ?, is_estimate = 0, range_lo = NULL, range_hi = NULL WHERE id = ?',
    raw, cents, id,
  );
}

/** Tutti i movimenti con importo (spese, entrate, saldi): servono per calcolare il saldo del conto. */
export function listMovements(): Movement[] {
  return db
    .getAllSync<{
      id: number; kind: string; amount_cents: number; date: string; status: string; is_estimate: number;
      range_lo: number | null; range_hi: number | null; in_forecast: number; description: string; recurring_id: number | null;
    }>(
      `SELECT id, kind, amount_cents, date, status, is_estimate, range_lo, range_hi, in_forecast, description, recurring_id FROM lines
       WHERE kind IN ('expense', 'income', 'balance') AND amount_cents IS NOT NULL`,
    )
    .map((r) => ({
      id: r.id,
      kind: r.kind as Movement['kind'],
      amountCents: r.amount_cents,
      date: r.date,
      status: r.status as Status,
      isEstimate: r.is_estimate === 1,
      range: r.range_lo !== null && r.range_hi !== null ? [r.range_lo, r.range_hi] as [number, number] : null,
      inForecast: r.in_forecast !== 0,
      description: r.description,
      fixed: r.recurring_id !== null,
    }));
}

export interface MonthSummary {
  ym: string;          // "2026-12"
  spent: number;       // spese del mese (fatte + previste)
  income: number;      // entrate del mese (positivo)
  hasPlanned: boolean;
}

/** Riepilogo per mese, per il calendario. */
export function monthSummaries(): MonthSummary[] {
  return db
    .getAllSync<{ ym: string; spent: number; income: number; planned: number }>(
      `SELECT substr(date, 1, 7) AS ym,
              COALESCE(SUM(CASE WHEN kind = 'expense' THEN amount_cents END), 0) AS spent,
              COALESCE(-SUM(CASE WHEN kind = 'income' THEN amount_cents END), 0) AS income,
              MAX(CASE WHEN status = 'planned' THEN 1 ELSE 0 END) AS planned
       FROM lines WHERE in_forecast <> 0 GROUP BY ym`,
    )
    .map((r) => ({ ym: r.ym, spent: r.spent, income: r.income, hasPlanned: r.planned === 1 }));
}

/** Imposta quanto c'è sul conto oggi: una riga "saldo" che fa da punto di partenza per i calcoli. */
export function insertBalance(cents: number, date: string, raw: string): number {
  const res = db.runSync(
    `INSERT INTO lines (raw, kind, description, amount_cents, is_estimate, date, status, created_at)
     VALUES (?, 'balance', 'saldo', ?, 0, ?, 'done', ?)`,
    raw, cents, date, new Date().toISOString(),
  );
  return res.lastInsertRowId;
}

export interface YearMonth { m: number; spent: number; income: number; hasPlanned: boolean }

/** Bilancio di un anno, mese per mese (fatte + previste). */
export function yearSummary(y: number): YearMonth[] {
  const rows = db.getAllSync<{ m: string; spent: number; income: number; planned: number }>(
    `SELECT substr(date, 6, 2) AS m,
            COALESCE(SUM(CASE WHEN kind = 'expense' THEN amount_cents END), 0) AS spent,
            COALESCE(-SUM(CASE WHEN kind = 'income' THEN amount_cents END), 0) AS income,
            MAX(CASE WHEN status = 'planned' AND kind IN ('expense', 'income') THEN 1 ELSE 0 END) AS planned
     FROM lines WHERE substr(date, 1, 4) = ? AND in_forecast <> 0 GROUP BY m`,
    String(y),
  );
  const byM = new Map(rows.map((r) => [Number(r.m), r]));
  return Array.from({ length: 12 }, (_, i) => {
    const r = byM.get(i + 1);
    return { m: i + 1, spent: r?.spent ?? 0, income: r?.income ?? 0, hasPlanned: r?.planned === 1 };
  });
}

/** Spese dell'anno per categoria ("#spesa"), dalla più alta. Senza categoria = null. */
export function yearTags(y: number): { tag: string | null; spent: number }[] {
  return db.getAllSync<{ tag: string | null; spent: number }>(
    `SELECT tag, SUM(amount_cents) AS spent FROM lines
     WHERE kind = 'expense' AND substr(date, 1, 4) = ? AND in_forecast <> 0 GROUP BY tag ORDER BY spent DESC`,
    String(y),
  );
}

/** Colori scelti a mano per le categorie (quelle non scelte usano il colore automatico). */
export function getTagColors(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of db.getAllSync<{ tag: string; color: string }>('SELECT tag, color FROM tag_colors')) out[r.tag] = r.color;
  return out;
}

export function setTagColor(tag: string, color: string) {
  db.runSync('INSERT INTO tag_colors (tag, color) VALUES (?, ?) ON CONFLICT(tag) DO UPDATE SET color = excluded.color', tag, color);
}

// ---------- Titoli delle categorie ----------

/** Titoli scritti da soli in un mese ("2026-12"): categoria → data, o null se non ne hanno una. */
export function getTagTitles(ym: string): Map<string, string | null> {
  return new Map(
    db.getAllSync<{ tag: string; date: string | null }>('SELECT tag, date FROM tag_titles WHERE ym = ? ORDER BY rowid', ym).map((r) => [r.tag, r.date]),
  );
}

export function deleteTagTitle(ym: string, tag: string) {
  db.runSync('DELETE FROM tag_titles WHERE ym = ? AND tag = ?', ym, tag);
}

function setTagTitle(ym: string, tag: string, date: string | null) {
  db.runSync('INSERT INTO tag_titles (ym, tag, date) VALUES (?, ?, ?) ON CONFLICT(ym, tag) DO UPDATE SET date = excluded.date', ym, tag, date);
}

/** Data che il titolo dà alle voci: solo finché quel giorno deve ancora arrivare. */
export function tagTitleDate(ym: string, tag: string | null, today: string): string | null {
  const date = tag ? getTagTitles(ym).get(tag) ?? null : null;
  return date && date > today ? date : null;
}

/**
 * "#regali il 28" scritto nella pagina "ym": crea il titolo e le voci sotto prendono quella data.
 * Restano ferme le fisse e le voci con una data loro. Con "oggi" la data si toglie; un giorno passato sposta le voci lì, già spese.
 * Restituisce le righe cambiate (com'erano prima) e come annullare.
 */
export function applyTagTitle(ym: string, { tag, date }: TagTitle, today: string): { changed: Line[]; undo: () => void } {
  const to = date ? ymOf(date) : ym;
  const yms = [...new Set([ym, to])];
  const before = yms.map((m) => ({ m, had: getTagTitles(m).has(tag), date: getTagTitles(m).get(tag) ?? null }));
  const changed: Line[] = [];
  const dateBack = (l: Line) => db.runSync('UPDATE lines SET date = ?, status = ? WHERE id = ?', l.date, l.status, l.id);
  db.withTransactionSync(() => {
    if (!date) {
      // solo il titolo: se c'era già resta com'è
      if (!before[0].had) setTagTitle(ym, tag, null);
      return;
    }
    for (const m of yms) {
      const old = tagTitleDate(m, tag, today);
      for (const l of listMonth({ y: Number(m.slice(0, 4)), m: Number(m.slice(5, 7)) })) {
        if (l.tag !== tag || l.recurringId !== null || (l.kind !== 'expense' && l.kind !== 'income')) continue;
        // "oggi" = data tolta: ci tornano solo le voci che l'avevano presa dal titolo
        if (!followsTitle(l, old) || (date === today && l.date !== old)) continue;
        const status: Status = date > today ? 'planned' : 'done';
        if (l.date === date && l.status === status) continue;
        changed.push(l);
        dateBack({ ...l, date, status });
      }
    }
    if (to !== ym) deleteTagTitle(ym, tag);
    setTagTitle(to, tag, date > today ? date : null);
  });
  return {
    changed,
    undo: () => db.withTransactionSync(() => {
      changed.forEach(dateBack);
      for (const b of before) {
        if (b.had) setTagTitle(b.m, tag, b.date);
        else deleteTagTitle(b.m, tag);
      }
    }),
  };
}

/**
 * Cambia nome a una categoria in tutti i mesi, fisse comprese. Se il nome nuovo c'è già, le due diventano una.
 * "color" = il colore che si vede, che resta lo stesso. Restituisce come annullare.
 */
export function renameTag(from: string, to: string, color: string): () => void {
  const lines = db.getAllSync<{ id: number; raw: string }>('SELECT id, raw FROM lines WHERE tag = ?', from);
  const rules = db.getAllSync<{ id: number; raw: string }>('SELECT id, raw FROM recurring WHERE tag = ?', from);
  const titles = db.getAllSync<{ n: number; ym: string; tag: string; date: string | null }>(
    'SELECT rowid AS n, ym, tag, date FROM tag_titles WHERE tag IN (?, ?)', from, to);
  const colors = db.getAllSync<{ tag: string; color: string }>('SELECT tag, color FROM tag_colors WHERE tag IN (?, ?)', from, to);
  const merging = colors.some((c) => c.tag === to)
    || db.getFirstSync('SELECT 1 AS x FROM lines WHERE tag = ? LIMIT 1', to) !== null || titles.some((t) => t.tag === to);
  const word = new RegExp(`#${from}(?![\\p{L}\\p{N}_-])`, 'giu');
  db.withTransactionSync(() => {
    for (const l of lines) db.runSync('UPDATE lines SET raw = ?, tag = ? WHERE id = ?', l.raw.replace(word, `#${to}`), to, l.id);
    for (const r of rules) db.runSync('UPDATE recurring SET raw = ?, tag = ? WHERE id = ?', r.raw.replace(word, `#${to}`), to, r.id);
    for (const t of titles) {
      if (t.tag !== from) continue;
      if (titles.some((o) => o.tag === to && o.ym === t.ym)) deleteTagTitle(t.ym, from);
      else db.runSync('UPDATE tag_titles SET tag = ? WHERE ym = ? AND tag = ?', to, t.ym, from);
    }
    db.runSync('DELETE FROM tag_colors WHERE tag = ?', from);
    if (!merging) setTagColor(to, color);
    renameClosed(from, to);
  });
  return () => db.withTransactionSync(() => {
    renameClosed(to, from);
    for (const l of lines) db.runSync('UPDATE lines SET raw = ?, tag = ? WHERE id = ?', l.raw, from, l.id);
    for (const r of rules) db.runSync('UPDATE recurring SET raw = ?, tag = ? WHERE id = ?', r.raw, from, r.id);
    db.runSync('DELETE FROM tag_titles WHERE tag IN (?, ?)', from, to);
    for (const t of titles) db.runSync('INSERT INTO tag_titles (rowid, ym, tag, date) VALUES (?, ?, ?, ?)', t.n, t.ym, t.tag, t.date);
    db.runSync('DELETE FROM tag_colors WHERE tag IN (?, ?)', from, to);
    for (const c of colors) setTagColor(c.tag, c.color);
  });
}

export function setInForecast(id: number, on: boolean) {
  db.runSync('UPDATE lines SET in_forecast = ? WHERE id = ?', on ? 1 : 0, id);
}

/** "Togli il conto": cancello i saldi impostati, l'app torna a mostrare solo spese ed entrate. */
export function deleteBalances() {
  db.runSync("DELETE FROM lines WHERE kind = 'balance'");
}

export const hasBalance = () =>
  (db.getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM lines WHERE kind = 'balance'")?.n ?? 0) > 0;

// ---------- Spese fisse ----------

export interface RecurringRule {
  id: number;
  raw: string;
  kind: 'expense' | 'income' | 'note'; // note = promemoria fisso senza cifra
  description: string;
  amountCents: number;
  isEstimate: boolean;
  rangeCents: [number, number] | null;
  tag: string | null;
  day: number;
  startYm: string;
  every: number;
  /** 'month' (di base) o 'week'. */
  unit: Unit;
  /** Per le settimanali: il primo giorno. */
  startDate: string | null;
  /** Stima "30-50": cosa conto, come in Line. */
  low?: number;
}

interface RuleRow {
  id: number; raw: string; kind: string; description: string; amount_cents: number; is_estimate: number;
  range_lo: number | null; range_hi: number | null; tag: string | null; day: number; start_ym: string;
  every: number; unit?: string | null; start_date?: string | null; low?: number | null;
}

const toRule = (r: RuleRow): RecurringRule => ({
  id: r.id,
  raw: r.raw,
  kind: r.kind as RecurringRule['kind'],
  description: r.description,
  amountCents: r.amount_cents,
  isEstimate: r.is_estimate === 1,
  rangeCents: r.range_lo !== null && r.range_hi !== null ? [r.range_lo, r.range_hi] : null,
  tag: r.tag,
  day: r.day,
  startYm: r.start_ym,
  every: r.every ?? 1,
  unit: r.unit === 'week' || r.unit === 'day' ? r.unit : 'month',
  startDate: r.start_date ?? null,
  low: r.low ?? 0,
});

/** Spese fisse attive, per giorno del mese. */
export function listRecurring(): RecurringRule[] {
  return db.getAllSync<RuleRow>('SELECT * FROM recurring WHERE end_ym IS NULL ORDER BY day, id').map(toRule);
}

/** Nuova spesa fissa: il giorno e il primo mese vengono dalla data letta ("il 5" → prossimo 5). */
export function createRecurring(p: ParsedLine, dayOverride?: number, today = todayIso()): number {
  const res = db.runSync(
    `INSERT INTO recurring (raw, kind, description, amount_cents, is_estimate, range_lo, range_hi, tag, day, start_ym, every, created_at, unit, start_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    p.raw.trim(), p.kind, p.description, p.amountCents ?? 0, p.isEstimate ? 1 : 0,
    p.rangeCents?.[0] ?? null, p.rangeCents?.[1] ?? null, p.tag, dayOverride ?? Number(p.date.slice(8, 10)), ymOf(p.date),
    p.every, new Date().toISOString(), byDate(p.unit) ? p.unit : 'month', p.date,
  );
  const id = res.lastInsertRowId;
  // C'era già la stessa fissa: diventano una sola, che segue la data appena scritta
  if (twinsOf(id).length) dropped.push(...startRuleFrom(id, -1, p.date, today, dayOverride));
  return id;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Altre fisse uguali a questa (nome, importo e frequenza), attive o ferme: sono la stessa spesa scritta due volte. */
export function twinsOf(ruleId: number): number[] {
  const all = db.getAllSync<RuleRow>('SELECT * FROM recurring').map(toRule);
  const me = all.find((r) => r.id === ruleId);
  if (!me || !me.description.trim()) return [];
  return all
    .filter((r) => r.id !== ruleId && r.kind === me.kind && r.amountCents === me.amountCents && r.every === me.every
      && (r.unit ?? 'month') === (me.unit ?? 'month') && sameName(r.description, me.description))
    .map((r) => r.id);
}

/** Righe doppie tolte creando una fissa che c'era già: da qui si annullano le loro notifiche. */
let dropped: Line[] = [];
export function takeDropped(): Line[] {
  const out = dropped;
  dropped = [];
  return out;
}

/**
 * Crea le righe previste delle spese fisse per tutti i mesi fino a "upTo" (compreso) che non sono ancora state generate.
 * Restituisce gli id delle righe nuove, per programmare le notifiche.
 */
export function ensureRecurring(upTo: string): number[] {
  const created: number[] = [];
  const now = new Date().toISOString();
  db.withTransactionSync(() => {
    for (const r of db.getAllSync<RuleRow>('SELECT * FROM recurring WHERE end_ym IS NULL').map(toRule)) {
      const done = new Set(
        db.getAllSync<{ ym: string }>('SELECT ym FROM recurring_log WHERE recurring_id = ?', r.id).map((x) => x.ym),
      );
      for (const { key, date } of ruleOccurrences(r, upTo)) {
        if (done.has(key)) continue;
        const res = db.runSync(
          `INSERT INTO lines (raw, kind, description, amount_cents, is_estimate, range_lo, range_hi, date, tag, status, created_at, recurring_id, low)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?, ?)`,
          instanceRaw(r), r.kind, r.description, r.kind === 'note' ? null : r.amountCents, r.isEstimate ? 1 : 0,
          r.rangeCents?.[0] ?? null, r.rangeCents?.[1] ?? null, date, r.tag, now, r.id, r.low ?? 0,
        );
        db.runSync('INSERT OR IGNORE INTO recurring_log (recurring_id, ym) VALUES (?, ?)', r.id, key);
        created.push(res.lastInsertRowId);
      }
    }
  });
  return created;
}

/** Righe future ancora da pagare di una spesa fissa (vengono tolte se la fermo o la cambio). */
function futurePlanned(ruleId: number, today: string): Line[] {
  return db
    .getAllSync<Row>("SELECT * FROM lines WHERE recurring_id = ? AND status = 'planned' AND date > ?", ruleId, today)
    .map(toLine);
}

/** Smetto una spesa fissa: niente più righe nuove, tolgo quelle future non ancora pagate (restituite per le notifiche). */
export function stopRecurring(ruleId: number, today: string): Line[] {
  const gone = futurePlanned(ruleId, today);
  db.withTransactionSync(() => {
    db.runSync('UPDATE recurring SET end_ym = ? WHERE id = ?', ymOf(today), ruleId);
    for (const l of gone) db.runSync('DELETE FROM lines WHERE id = ?', l.id);
  });
  return gone;
}

/**
 * Cambio una spesa fissa (testo, giorno, frequenza): aggiorno la regola e rigenero le righe future non ancora pagate.
 * Se cambiano giorno o frequenza, il conteggio riparte dal mese corrente.
 */
export function updateRecurring(
  ruleId: number,
  p: ParsedLine,
  day: number,
  every: number,
  today: string,
): Line[] {
  const gone = futurePlanned(ruleId, today);
  const before = db.getFirstSync<RuleRow>('SELECT * FROM recurring WHERE id = ?', ruleId);
  const scheduleChanged = !before || before.day !== day || (before.every ?? 1) !== every;
  // Nuova partenza: questo mese se il giorno non è ancora passato, altrimenti il prossimo.
  const thisYm = ymOf(today);
  const startYm = !scheduleChanged ? before!.start_ym
    : instanceDate(thisYm, day) >= today ? thisYm : nextYm(thisYm);
  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE recurring SET raw = ?, kind = ?, description = ?, amount_cents = ?, is_estimate = ?, range_lo = ?, range_hi = ?,
         tag = ?, day = ?, every = ?, start_ym = ? WHERE id = ?`,
      p.raw.trim(), p.kind, p.description, p.amountCents ?? 0, p.isEstimate ? 1 : 0,
      p.rangeCents?.[0] ?? null, p.rangeCents?.[1] ?? null, p.tag, day, every, startYm, ruleId,
    );
    for (const l of gone) {
      db.runSync('DELETE FROM lines WHERE id = ?', l.id);
      db.runSync('DELETE FROM recurring_log WHERE recurring_id = ? AND (ym = ? OR ym = ?)', ruleId, ymOf(l.date), l.date);
    }
    // Se ricomincia da questo mese e la riga del mese non era ancora stata pagata, la rigenero con i dati nuovi.
    // (solo i mesi in cui non c'è già una riga, per esempio una già pagata: così non si duplica)
    if (scheduleChanged) {
      db.runSync(
        `DELETE FROM recurring_log WHERE recurring_id = ? AND ym >= ?
           AND ym NOT IN (SELECT substr(date, 1, 7) FROM lines WHERE recurring_id = ?)`,
        ruleId, startYm, ruleId,
      );
    }
  });
  return gone;
}

const nextYm = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/**
 * Previste (non fisse): quando arriva il giorno diventano spese/entrate fatte.
 * Quelle scritte oggi per oggi ("devo pagare…", o aggiunte da Previste) restano previste fino a domani.
 */
export function settlePlanned(today: string) {
  const [y, m, d] = today.split('-').map(Number);
  const midnight = new Date(y, m - 1, d).toISOString();
  db.runSync(
    `UPDATE lines SET status = 'done' WHERE recurring_id IS NULL AND status = 'planned' AND kind IN ('expense', 'income')
       AND (date < ? OR (date = ? AND created_at < ?))`,
    today, today, midnight,
  );
}

/** Le fisse non vanno confermate a mano: quando arriva il giorno contano da sole come fatte. */
export function settleFixed(today: string) {
  db.runSync("UPDATE lines SET status = 'done' WHERE recurring_id IS NOT NULL AND status = 'planned' AND date <= ?", today);
}

/** Previste da oggi in poi: le loro notifiche vengono riallineate a ogni apertura. */
export function plannedFromIds(today: string): number[] {
  return db
    .getAllSync<{ id: number }>(
      "SELECT id FROM lines WHERE status = 'planned' AND date >= ? AND (kind IN ('expense', 'income') OR recurring_id IS NOT NULL)",
      today,
    )
    .map((r) => r.id);
}

export function getSetting(key: string): string | null {
  return db.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)?.value ?? null;
}

export function setSetting(key: string, value: string) {
  db.runSync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}

// ---------- Stime "30-50": ogni riga conta la più alta, la più bassa o la media ----------

/** Cambia la cifra che conta per questa riga. Una fissa cambia da questo mese in poi. */
export function setCounts(l: Line, v: number) {
  db.withTransactionSync(() => {
    db.runSync('UPDATE lines SET low = ? WHERE id = ?', v, l.id);
    if (l.recurringId !== null) {
      db.runSync('UPDATE recurring SET low = ? WHERE id = ?', v, l.recurringId);
      db.runSync('UPDATE lines SET low = ? WHERE recurring_id = ? AND date >= ?', v, l.recurringId, l.date);
    }
  });
  settleEstimates();
}

/** Ogni riga "30-50" conta la cifra scelta, anche se l'ho appena scritta o modificata. */
export function settleEstimates() {
  db.runSync(
    `UPDATE lines SET amount_cents = CASE kind WHEN 'income' THEN -1 ELSE 1 END *
       CASE WHEN low = 1 OR (low = 0 AND kind = 'income') THEN range_lo
            WHEN low = 2 THEN (range_lo + range_hi + 1) / 2
            ELSE range_hi END
     WHERE kind IN ('expense', 'income') AND range_lo IS NOT NULL AND range_hi IS NOT NULL`,
  );
}

// ---------- Categorie chiuse: si vede solo il titolo, mese per mese. Non tocca i conti. ----------

export function getClosedTags(ym: string): ReadonlySet<string> {
  return new Set(JSON.parse(getSetting(`closed:${ym}`) ?? '[]') as string[]);
}

export function setTagClosed(ym: string, tag: string, closed: boolean) {
  const tags = new Set(getClosedTags(ym));
  if (closed) tags.add(tag);
  else tags.delete(tag);
  setSetting(`closed:${ym}`, JSON.stringify([...tags]));
}

/** La categoria ha cambiato nome: dov'era chiusa resta chiusa. */
function renameClosed(from: string, to: string) {
  for (const { key } of db.getAllSync<{ key: string }>("SELECT key FROM settings WHERE key LIKE 'closed:%'")) {
    const ym = key.slice('closed:'.length);
    if (!getClosedTags(ym).has(from)) continue;
    setTagClosed(ym, from, false);
    setTagClosed(ym, to, true);
  }
}

export interface CalendarItem { ym: string; day: number; description: string; amountCents: number; isEstimate: boolean }

/** Previste non fisse, per il calendario (pallino arancione). */
export function plannedForCalendar(): CalendarItem[] {
  return db
    .getAllSync<{ date: string; description: string; amount_cents: number; is_estimate: number }>(
      `SELECT date, description, amount_cents, is_estimate FROM lines
       WHERE status = 'planned' AND recurring_id IS NULL AND kind IN ('expense', 'income') AND amount_cents IS NOT NULL
         AND in_forecast <> 0
       ORDER BY date, id`,
    )
    .map((r) => ({
      ym: r.date.slice(0, 7),
      day: Number(r.date.slice(8, 10)),
      description: r.description || 'spesa',
      amountCents: r.amount_cents,
      isEstimate: !!r.is_estimate,
    }));
}

/** Cambio solo la data di una riga (toccando il giorno). */
/** "own" = giorno scelto a mano; se manca resta com'era. */
export function setDate(id: number, date: string, status: Status, raw: string, own?: boolean) {
  db.runSync('UPDATE lines SET date = ?, status = ?, raw = ? WHERE id = ?', date, status, raw, id);
  if (own !== undefined) db.runSync('UPDATE lines SET own_date = ? WHERE id = ?', own ? 1 : 0, id);
}

/** Giorno di una spesa fissa (0 = senza data). */
export function ruleDay(ruleId: number): number | null {
  return db.getFirstSync<{ day: number }>('SELECT day FROM recurring WHERE id = ?', ruleId)?.day ?? null;
}

/**
 * Tolgo la ricorrenza: la fissa smette di esistere. La riga del mese "keepYm" (e quelle già passate) restano
 * come righe normali; le righe future non ancora pagate degli altri mesi spariscono (restituite per le notifiche).
 */
export function removeRecurrence(ruleId: number, keepYm: string, today: string): Line[] {
  const gone = db
    .getAllSync<Row>(
      "SELECT * FROM lines WHERE recurring_id = ? AND status = 'planned' AND date > ? AND substr(date, 1, 7) <> ?",
      ruleId, today, keepYm,
    )
    .map(toLine);
  db.withTransactionSync(() => {
    for (const l of gone) db.runSync('DELETE FROM lines WHERE id = ?', l.id);
    db.runSync('UPDATE lines SET recurring_id = NULL WHERE recurring_id = ?', ruleId);
    db.runSync('DELETE FROM recurring_log WHERE recurring_id = ?', ruleId);
    db.runSync('DELETE FROM recurring WHERE id = ?', ruleId);
  });
  return gone;
}

/**
 * Fisse dei mesi non ancora creati (le righe si creano solo fino al mese dopo): per il bilancio di fine anno.
 * Importo con segno: spesa positiva, entrata negativa. I promemoria senza cifra non contano.
 */
export interface FixedItem { ym: string; day: number; description: string; amountCents: number; isEstimate: boolean; noDate: boolean }

export function projectedFixed(upToYm: string): FixedItem[] {
  const out: FixedItem[] = [];
  for (const r of db.getAllSync<RuleRow>('SELECT * FROM recurring WHERE end_ym IS NULL').map(toRule)) {
    if (r.kind === 'note') continue;
    const done = new Set(
      db.getAllSync<{ ym: string }>('SELECT ym FROM recurring_log WHERE recurring_id = ?', r.id).map((x) => x.ym),
    );
    for (const { key, date } of ruleOccurrences(r, upToYm)) {
      if (!done.has(key)) {
        out.push({
          ym: date.slice(0, 7), day: Number(date.slice(8, 10)), description: r.description || 'spesa',
          amountCents: r.amountCents, isEstimate: r.isEstimate, noDate: (r.unit ?? 'month') === 'month' && r.day === NO_DAY,
        });
      }
    }
  }
  return out;
}

/**
 * Righe delle fisse già create (le stesse che si vedono nelle pagine dei mesi), per il calendario.
 * Così il calendario mostra quello che c'è davvero: se una riga è spostata o cancellata, lo è anche lì.
 */
export function fixedForCalendar(): FixedItem[] {
  return db
    .getAllSync<{ date: string; description: string; amount_cents: number; is_estimate: number; no_date: number | null }>(
      `SELECT l.date, l.description, l.amount_cents, l.is_estimate,
              (r.day = 0 AND (r.unit IS NULL OR r.unit = 'month')) AS no_date
       FROM lines l LEFT JOIN recurring r ON r.id = l.recurring_id
       WHERE l.recurring_id IS NOT NULL AND l.kind IN ('expense', 'income') AND l.amount_cents IS NOT NULL
       ORDER BY l.date, l.id`,
    )
    .map((x) => ({
      ym: x.date.slice(0, 7),
      day: Number(x.date.slice(8, 10)),
      description: x.description || 'spesa',
      amountCents: x.amount_cents,
      isEstimate: !!x.is_estimate,
      noDate: x.no_date === 1,
    }));
}

/** Ordine scelto a mano: salvo la posizione di ogni riga del mese nell'ordine dato. */
export function setPositions(ids: number[]) {
  db.withTransactionSync(() => {
    ids.forEach((id, i) => db.runSync('UPDATE lines SET pos = ? WHERE id = ?', (i + 1) * 10, id));
  });
}

type Place = Pick<Line, 'id' | 'raw' | 'tag' | 'date' | 'status'>;

/** Righe trascinate ("from" com'erano, "to" come diventano): nuovo ordine del mese, categoria e data. Restituisce come annullare. */
export function moveLines(from: Place[], to: Place[], ids: number[]): () => void {
  const was = ids.map((id) => ({ id, pos: db.getFirstSync<{ pos: number | null }>('SELECT pos FROM lines WHERE id = ?', id)?.pos ?? null }));
  const put = (ls: Place[]) => db.withTransactionSync(() => {
    for (const x of ls) db.runSync('UPDATE lines SET raw = ?, tag = ?, date = ?, status = ? WHERE id = ?', x.raw, x.tag, x.date, x.status, x.id);
  });
  put(to);
  setPositions(ids);
  return () => {
    put(from);
    for (const w of was) db.runSync('UPDATE lines SET pos = ? WHERE id = ?', w.pos, w.id);
  };
}

/** La riga esce dalla categoria e resta dov'è. */
export function clearTag(id: number) {
  db.runSync('UPDATE lines SET tag = NULL WHERE id = ?', id);
}

/** La riga perde il posto scelto a mano (ha cambiato categoria): va in fondo al suo gruppo. */
export function clearPosition(id: number) {
  db.runSync('UPDATE lines SET pos = NULL WHERE id = ?', id);
}

/** Promemoria di una sola riga (null = usa quelli generali). */
export function setLineReminder(id: number, json: string | null) {
  db.runSync('UPDATE lines SET reminder = ? WHERE id = ?', json, id);
}

/** Promemoria di una spesa fissa: valgono per tutti i suoi mesi (null = quelli generali). */
export function setRuleReminder(ruleId: number, json: string | null) {
  db.runSync('UPDATE recurring SET reminder = ? WHERE id = ?', json, ruleId);
}

export function getRuleReminder(ruleId: number): string | null {
  return db.getFirstSync<{ reminder: string | null }>('SELECT reminder FROM recurring WHERE id = ?', ruleId)?.reminder ?? null;
}

/** Righe future (ancora previste) di una fissa: per riprogrammarne le notifiche. */
export function plannedOfRule(ruleId: number, today: string): number[] {
  return db
    .getAllSync<{ id: number }>("SELECT id FROM lines WHERE recurring_id = ? AND status = 'planned' AND date >= ?", ruleId, today)
    .map((r) => r.id);
}

/** Previste e fisse ancora da pagare, da oggi in poi: per la pagina Notifiche ("per ogni spesa"). */
export function upcomingPlanned(today: string, limit = 60): Line[] {
  return db
    .getAllSync<Row>(
      `SELECT * FROM lines WHERE status = 'planned' AND date >= ? AND in_forecast <> 0
         AND (kind IN ('expense', 'income') OR recurring_id IS NOT NULL) ORDER BY date, id LIMIT ?`,
      today, limit,
    )
    .map(toLine);
}

/** Pallino di una riga: null = nessuno, 0 = vuoto, 1 = spuntato. */
export function setCheckbox(id: number, value: number | null) {
  db.runSync('UPDATE lines SET checkbox = ? WHERE id = ?', value, id);
}

/**
 * Cambio ogni quanto si ripete una fissa (menu Ripeti): mesi o settimane, partendo dalla data "anchor"
 * (la riga su cui l'ho cambiata). Tolgo le righe future non pagate e le rigenero; quelle che restano non si duplicano.
 */
export function setRuleSchedule(ruleId: number, unit: Unit, every: number, anchor: string, today: string): Line[] {
  const gone = futurePlanned(ruleId, today);
  db.withTransactionSync(() => {
    for (const l of gone) db.runSync('DELETE FROM lines WHERE id = ?', l.id);
    db.runSync('DELETE FROM recurring_log WHERE recurring_id = ?', ruleId);
    db.runSync(
      'UPDATE recurring SET unit = ?, every = ?, start_ym = ?, start_date = ?, day = CASE WHEN ? <> \'month\' THEN day ELSE ? END WHERE id = ?',
      unit, every, ymOf(anchor), anchor, unit, Number(anchor.slice(8, 10)), ruleId,
    );
    // le righe rimaste (già pagate o di oggi) contano come già create: sia il mese sia il giorno
    // (mensile: il mese conta come fatto se la riga rimasta non è prima della data scelta in quello stesso mese)
    for (const r of db.getAllSync<{ date: string }>('SELECT date FROM lines WHERE recurring_id = ?', ruleId)) {
      if (byDate(unit)) db.runSync('INSERT OR IGNORE INTO recurring_log (recurring_id, ym) VALUES (?, ?)', ruleId, r.date);
      else if (!(r.date.slice(0, 7) === anchor.slice(0, 7) && r.date < anchor)) {
        db.runSync('INSERT OR IGNORE INTO recurring_log (recurring_id, ym) VALUES (?, ?)', ruleId, r.date.slice(0, 7));
      }
    }
  });
  return gone;
}

/**
 * Vero se dopo "date" ho cancellato a mano qualche riga di questa fissa: risultano più mesi creati che righe.
 * (Una riga solo spostata in un altro mese non conta: la riga c'è ancora.)
 */
export function hasDeletedAfter(ruleId: number, date: string): boolean {
  const row = db.getFirstSync<RuleRow>('SELECT * FROM recurring WHERE id = ?', ruleId);
  if (!row) return false;
  const keyOf = (iso: string) => (byDate(toRule(row).unit) ? iso : ymOf(iso));
  const after = keyOf(date);
  const created = db.getAllSync<{ ym: string }>('SELECT ym FROM recurring_log WHERE recurring_id = ?', ruleId).filter((x) => x.ym > after);
  const left = db.getAllSync<{ date: string }>('SELECT date FROM lines WHERE recurring_id = ?', ruleId).filter((x) => keyOf(x.date) > after);
  return created.length > left.length;
}

/** Fotografia di una fissa e delle sue doppie (regola, righe, mesi creati): la funzione restituita la rimette com'era ("Annulla"). */
export function snapshotRule(ruleId: number): () => void {
  const ids = [ruleId, ...twinsOf(ruleId)];
  type Any = Record<string, string | number | null>;
  const tables: [string, Any[]][] = [
    ['recurring', ids.flatMap((id) => db.getAllSync<Any>('SELECT * FROM recurring WHERE id = ?', id))],
    ['lines', ids.flatMap((id) => db.getAllSync<Any>('SELECT * FROM lines WHERE recurring_id = ?', id))],
    ['recurring_log', ids.flatMap((id) => db.getAllSync<Any>('SELECT * FROM recurring_log WHERE recurring_id = ?', id))],
  ];
  return () =>
    db.withTransactionSync(() => {
      for (const id of ids) {
        db.runSync('DELETE FROM lines WHERE recurring_id = ?', id);
        db.runSync('DELETE FROM recurring_log WHERE recurring_id = ?', id);
        db.runSync('DELETE FROM recurring WHERE id = ?', id);
      }
      for (const [table, rows] of tables) {
        for (const r of rows) {
          const cols = Object.keys(r);
          db.runSync(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => r[c]));
        }
      }
    });
}

/**
 * Nuova data su una riga fissa ("in realtà è dal 10 ottobre", "non il 3 ma il 9"): la fissa riparte da lì.
 * Le righe dei mesi dopo restano (con importo, avvisi e spunte) e prendono il nuovo giorno; quelle che mancano,
 * anche perché cancellate, le ricrea ensureRecurring.
 * Se con la nuova partenza un mese (o un giorno) non tocca più, la sua riga se ne va. Restituisce le righe tolte.
 * Se la fissa era ferma riparte, e ricompare anche nei mesi dopo.
 * Mai due righe nello stesso mese: se la stessa fissa era scritta due volte, diventa una sola.
 */
export function startRuleFrom(ruleId: number, lineId: number, date: string, today: string, day = Number(date.slice(8, 10))): Line[] {
  const row = db.getFirstSync<RuleRow>('SELECT * FROM recurring WHERE id = ?', ruleId);
  if (!row) return [];
  const { unit = 'month', every } = toRule(row);
  const twins = twinsOf(ruleId);
  db.withTransactionSync(() => {
    for (const t of twins) {
      db.runSync('UPDATE lines SET recurring_id = ? WHERE recurring_id = ?', ruleId, t);
      db.runSync('UPDATE recurring SET reminder = COALESCE(reminder, (SELECT reminder FROM recurring WHERE id = ?)) WHERE id = ?', t, ruleId);
      db.runSync('DELETE FROM recurring_log WHERE recurring_id = ?', t);
      db.runSync('DELETE FROM recurring WHERE id = ?', t);
    }
  });
  const keyOf = (iso: string) => (byDate(unit) ? iso : ymOf(iso));
  const rows = db.getAllSync<Row>('SELECT * FROM lines WHERE recurring_id = ? ORDER BY date, id', ruleId).map(toLine);
  const last = rows.reduce((m, l) => (l.date > m ? l.date : m), date);
  const due = new Map(ruleOccurrences({ unit, startYm: ymOf(date), startDate: date, every, day }, ymOf(last)).map((o) => [o.key, o.date]));
  const taken = new Set<string>();
  const earlier = new Set<string>(); // mesi prima della partenza, già con la loro riga
  const gone: Line[] = [];
  const place = (l: Line, iso: string) => {
    taken.add(keyOf(iso));
    if (iso !== l.date) db.runSync('UPDATE lines SET date = ?, status = ? WHERE id = ?', iso, iso > today ? 'planned' : 'done', l.id);
  };
  db.withTransactionSync(() => {
    db.runSync('UPDATE recurring SET end_ym = NULL WHERE id = ?', ruleId);
    // la riga toccata per ultima: se il suo mese non tocca più, prende il posto della prima
    const ordered = [...rows.filter((l) => l.id !== lineId), ...rows.filter((l) => l.id === lineId)];
    for (const l of ordered) {
      const key = keyOf(l.date);
      if (l.id !== lineId && key < keyOf(date) && !earlier.has(key)) {
        earlier.add(key); // prima della partenza: resta
        continue;
      }
      if (due.has(key) && !taken.has(key)) {
        place(l, due.get(key)!);
      } else if (l.id === lineId && !taken.has(keyOf(date))) {
        place(l, date);
      } else {
        db.runSync('DELETE FROM lines WHERE id = ?', l.id);
        gone.push(l);
      }
    }
    db.runSync('UPDATE recurring SET start_ym = ?, start_date = ?, day = CASE WHEN ? THEN day ELSE ? END WHERE id = ?',
      ymOf(date), date, byDate(unit) ? 1 : 0, day, ruleId);
    // creati = solo i mesi che hanno ancora una riga: gli altri tornano
    db.runSync('DELETE FROM recurring_log WHERE recurring_id = ?', ruleId);
    for (const key of taken) db.runSync('INSERT OR IGNORE INTO recurring_log (recurring_id, ym) VALUES (?, ?)', ruleId, key);
  });
  return gone;
}

/** Data della prossima riga ancora da pagare di una fissa (da oggi in poi), o null. */
export function nextDateOfRule(ruleId: number, today: string): string | null {
  return db.getFirstSync<{ date: string }>(
    "SELECT date FROM lines WHERE recurring_id = ? AND status = 'planned' AND date >= ? ORDER BY date LIMIT 1", ruleId, today,
  )?.date ?? null;
}

// ---------- Annulla e ripeti: fotografia di tutto quello che si scrive nella nota ----------

type AnyRow = Record<string, string | number | null>;
const SNAP_TABLES = ['recurring', 'recurring_log', 'tag_titles', 'tag_colors'] as const;

const insertRow = (table: string, r: AnyRow) => {
  const cols = Object.keys(r);
  db.runSync(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => r[c]));
};
/** Le righe come testo, per confrontarle. L'id della notifica non è una modifica mia: resta fuori. */
const lineRows = () =>
  db.getAllSync<Row & AnyRow>('SELECT * FROM lines ORDER BY id').map((r) => {
    const { notification_id: _n, ...rest } = r;
    return { id: r.id, text: JSON.stringify(rest), row: r };
  });

export function snapshot(): string {
  return JSON.stringify({
    lines: lineRows().map((l) => l.text),
    ...Object.fromEntries(SNAP_TABLES.map((t) => [t, db.getAllSync<AnyRow>(`SELECT * FROM ${t} ORDER BY rowid`)])),
  });
}

/** Rimette tutto com'era. "gone" = righe tolte o cambiate, com'erano adesso; "ids" = righe rimesse (avvisi da riprogrammare). */
export function restoreSnapshot(state: string): { gone: Line[]; ids: number[] } {
  const want = JSON.parse(state) as { lines: string[] } & Record<(typeof SNAP_TABLES)[number], AnyRow[]>;
  const now = lineRows();
  const keep = new Set(want.lines);
  const have = new Set(now.map((l) => l.text));
  const gone = now.filter((l) => !keep.has(l.text));
  const back = want.lines.filter((t) => !have.has(t)).map((t) => JSON.parse(t) as AnyRow);
  db.withTransactionSync(() => {
    for (const l of gone) deleteLine(l.id);
    for (const r of back) insertRow('lines', r);
    for (const t of SNAP_TABLES) {
      db.runSync(`DELETE FROM ${t}`);
      for (const r of want[t]) insertRow(t, r);
    }
  });
  return { gone: gone.map((l) => toLine(l.row)), ids: back.map((r) => Number(r.id)) };
}

// ---------- Eliminati di recente: le voci cancellate restano recuperabili per 30 giorni ----------

const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface TrashItem { line: Line; days: number }

/** Elimina una riga tenendone una copia. Gli spazi vuoti non si conservano. */
export function trashLine(id: number) {
  const row = db.getFirstSync<Row & AnyRow>('SELECT * FROM lines WHERE id = ?', id);
  if (row && row.raw.trim() !== '') {
    db.runSync('INSERT OR REPLACE INTO trash (line_id, row, deleted_at) VALUES (?, ?, ?)', id, JSON.stringify({ ...row, notification_id: null }), new Date().toISOString());
  }
  deleteLine(id);
}

/** Dalla più recente. Quelle tornate nella nota (con "Annulla" o le frecce) non ci sono; quelle scadute le butto. */
export function listTrash(): TrashItem[] {
  const now = Date.now();
  db.runSync('DELETE FROM trash WHERE deleted_at <= ?', new Date(now - TRASH_DAYS * DAY_MS).toISOString());
  return db
    .getAllSync<{ row: string; deleted_at: string }>('SELECT row, deleted_at FROM trash WHERE line_id NOT IN (SELECT id FROM lines) ORDER BY deleted_at DESC, line_id DESC')
    .map((t) => ({
      line: toLine(JSON.parse(t.row) as Row),
      days: Math.min(TRASH_DAYS, Math.ceil((new Date(t.deleted_at).getTime() + TRASH_DAYS * DAY_MS - now) / DAY_MS)),
    }));
}

/** Rimette la riga com'era. Se la sua fissa non c'è più, torna come voce normale. */
export function restoreFromTrash(id: number) {
  const t = db.getFirstSync<{ row: string }>('SELECT row FROM trash WHERE line_id = ?', id);
  if (!t || getLine(id)) return;
  const row = JSON.parse(t.row) as AnyRow;
  if (row.recurring_id !== null && !db.getFirstSync('SELECT 1 AS x FROM recurring WHERE id = ?', row.recurring_id)) row.recurring_id = null;
  insertRow('lines', row);
  db.runSync('DELETE FROM trash WHERE line_id = ?', id);
}
