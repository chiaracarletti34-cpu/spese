import { stripMarks } from './rich';
// Interpreta una riga di testo libero e ne ricava importo, data e descrizione.
// Funzione pura: "today" si passa dall'esterno, così i test sono deterministici.

export type LineKind = 'note' | 'expense' | 'income' | 'balance';

export interface ParsedLine {
  raw: string;
  kind: LineKind;
  description: string;
  /**
   * Centesimi con segno: positivo = spesa, negativo = entrata.
   * Per il saldo è il valore del conto così com'è. null per le note.
   */
  amountCents: number | null;
  isEstimate: boolean;
  /** Solo per i range "30-40": estremi in centesimi (positivi). */
  rangeCents: [number, number] | null;
  /** Data locale in formato YYYY-MM-DD. */
  date: string;
  hasExplicitDate: boolean;
  /** "devo pagare", "mi devono dare"…: da trattare come prevista anche senza data futura. */
  pending: boolean;
  /** Categoria scritta con "#", es. "#spesa" → "spesa". */
  tag: string | null;
  /** "ogni mese", "al mese", "fisso"…: spesa fissa che si ripete ogni mese. */
  recurring: boolean;
  /** Ogni quanti mesi si ripete (1 = ogni mese, 12 = ogni anno). */
  every: number;
  /** Unità della ripetizione: mesi (di base) o settimane. */
  unit?: 'month' | 'week' | 'day';
  /** Ora scritta ("alle 15", "alle 9:30", "15:30"): per gli avvisi. null = tutto il giorno. */
  time?: string | null;
  /** "s.d." / "senza data": data da definire (per le fisse: nessun giorno, niente notifiche). */
  noDate: boolean;
}

// ---------- Date ----------

interface Ymd { y: number; m: number; d: number } // m: 1-12

const WEEKDAYS: Record<string, number> = {
  domenica: 0,
  lunedi: 1, 'lunedì': 1,
  martedi: 2, 'martedì': 2,
  mercoledi: 3, 'mercoledì': 3,
  giovedi: 4, 'giovedì': 4,
  venerdi: 5, 'venerdì': 5,
  sabato: 6,
};

const RELATIVE: Record<string, number> = {
  ieri: -1, oggi: 0, domani: 1, dopodomani: 2, altroieri: -2,
  stasera: 0, stamattina: 0, stamani: 0, stanotte: 0, stamane: 0,
};

const MONTH_WORDS: Record<string, number> = {
  // abbreviazioni ambigue ("2 set di bicchieri", "3 mar") escluse apposta
  gennaio: 1, gen: 1, febbraio: 2, feb: 2, marzo: 3, aprile: 4, apr: 4, maggio: 5, giugno: 6, giu: 6,
  luglio: 7, lug: 7, agosto: 8, ago: 8, settembre: 9, sett: 9, ottobre: 10, ott: 10, novembre: 11, nov: 11,
  dicembre: 12, dic: 12,
};

const UNIT_DAYS: Record<string, number> = { giorno: 1, giorni: 1, settimana: 7, settimane: 7 };
const COUNT_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
};
const countOf = (t: string | undefined) => (t ? (/^\d{1,3}$/.test(t) ? Number(t) : COUNT_WORDS[t] ?? null) : null);

function addMonths(v: Ymd, n: number): Ymd {
  const idx = v.y * 12 + (v.m - 1) + n;
  const y = Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  return { y, m, d: Math.min(v.d, daysInMonth(y, m)) };
}

/**
 * Date dette a parole, su più parole: "l'altro ieri", "tra 3 giorni", "fra una settimana", "tra 2 mesi",
 * "la settimana prossima", "il mese prossimo", "fine mese", "inizio mese", "lunedì prossimo", "il 3 gennaio".
 */
function findPhraseDate(tokens: string[], today: Ymd, view?: MonthRef): { date: Ymd; used: number[] } | null {
  const low = tokens.map((t) => t.toLowerCase().replace(/[,;:!]+$/, ''));
  const idx = (from: number, n: number) => Array.from({ length: n }, (_, k) => from + k);
  const base: Ymd = view && (view.y !== today.y || view.m !== today.m) ? { y: view.y, m: view.m, d: 1 } : today;
  for (let i = 0; i < low.length; i++) {
    const a = low[i], b = low[i + 1], c = low[i + 2];
    if ((a === "l'altro" || a === 'l’altro') && b === 'ieri') return { date: addDays(today, -2), used: idx(i, 2) };
    // tra/fra N giorni/settimane/mesi
    if ((a === 'tra' || a === 'fra') && countOf(b) !== null) {
      const n = countOf(b)!;
      if (UNIT_DAYS[c] !== undefined) return { date: addDays(today, n * UNIT_DAYS[c]), used: idx(i, 3) };
      if (c === 'mese' || c === 'mesi') return { date: addMonths(today, n), used: idx(i, 3) };
    }
    // la settimana prossima / il mese prossimo / prossima settimana / prossimo mese
    const art = a === 'la' || a === 'il' ? 1 : 0;
    const w1 = low[i + art], w2 = low[i + art + 1];
    if (w1 === 'settimana' && w2 === 'prossima') return { date: addDays(today, 7), used: idx(i, art + 2) };
    if (w1 === 'mese' && w2 === 'prossimo') return { date: addMonths(today, 1), used: idx(i, art + 2) };
    if (a === 'prossima' && b === 'settimana') return { date: addDays(today, 7), used: idx(i, 2) };
    if (a === 'prossimo' && b === 'mese') return { date: addMonths(today, 1), used: idx(i, 2) };
    // fine mese / a fine mese / inizio mese (del mese che sto guardando; inizio = il 1 del prossimo se è già passato)
    if (a === 'fine' && b === 'mese') {
      const start = i > 0 && (low[i - 1] === 'a' || low[i - 1] === 'per') ? i - 1 : i;
      return { date: { y: base.y, m: base.m, d: daysInMonth(base.y, base.m) }, used: idx(start, i - start + 2) };
    }
    if (a === 'inizio' && b === 'mese') {
      const start = i > 0 && (low[i - 1] === 'a' || low[i - 1] === 'per') ? i - 1 : i;
      const first = base === today && today.d > 1 ? addMonths({ ...today, d: 1 }, 1) : { y: base.y, m: base.m, d: 1 };
      return { date: first, used: idx(start, i - start + 2) };
    }
    // lunedì prossimo / prossimo lunedì: sempre nel futuro (mai oggi)
    if (a in WEEKDAYS && (b === 'prossimo' || b === 'prossima')) {
      const d = nextWeekday(WEEKDAYS[a], addDays(today, 1));
      return { date: d, used: idx(i, 2) };
    }
    if ((a === 'prossimo' || a === 'prossima') && b in WEEKDAYS) {
      return { date: nextWeekday(WEEKDAYS[b], addDays(today, 1)), used: idx(i, 2) };
    }
    // (il) 3 gennaio [2027]
    const d = dayNumber(a);
    if (d !== null && MONTH_WORDS[b] !== undefined) {
      const year = c && /^\d{4}$/.test(c) ? Number(c) : null;
      const date = dayMonth(d, MONTH_WORDS[b], year, today);
      if (date) {
        const start = i > 0 && (low[i - 1] === 'il' || low[i - 1] === 'al') ? i - 1 : i;
        return { date, used: idx(start, i - start + 2 + (year ? 1 : 0)) };
      }
    }
  }
  return null;
}

const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();
const toDate = (v: Ymd) => new Date(v.y, v.m - 1, v.d);
const fromDate = (dt: Date): Ymd => ({ y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() });
const addDays = (v: Ymd, n: number) => fromDate(new Date(v.y, v.m - 1, v.d + n));
const diffDays = (a: Ymd, b: Ymd) => Math.round((toDate(a).getTime() - toDate(b).getTime()) / 86400000);

export const toIso = (v: Ymd) =>
  `${v.y}-${String(v.m).padStart(2, '0')}-${String(v.d).padStart(2, '0')}`;

/** Mese che si sta guardando nell'app, se diverso da quello di oggi. */
export interface MonthRef { y: number; m: number }

/**
 * "il 5": questo mese se non è ancora passato, altrimenti il prossimo.
 * Se sto guardando un altro mese, è il 5 di quel mese. Giorno oltre fine mese → ultimo giorno.
 */
function dayOfMonth(day: number, today: Ymd, view?: MonthRef): Ymd {
  if (view && (view.y !== today.y || view.m !== today.m)) {
    return { y: view.y, m: view.m, d: Math.min(day, daysInMonth(view.y, view.m)) };
  }
  let { y, m } = today;
  if (day < today.d) {
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return { y, m, d: Math.min(day, daysInMonth(y, m)) };
}

/** "15/1" senza anno: l'occorrenza più vicina a oggi (entro ±6 mesi), così vale sia per il passato recente sia per il futuro. */
function dayMonth(d: number, m: number, year: number | null, today: Ymd): Ymd | null {
  if (m < 1 || m > 12 || d < 1) return null;
  if (year !== null) {
    return d <= daysInMonth(year, m) ? { y: year, m, d } : null;
  }
  // 29/2 deve essere valido almeno in un anno bisestile vicino
  const candidates = [today.y - 1, today.y, today.y + 1]
    .filter((y) => d <= daysInMonth(y, m))
    .map((y) => ({ y, m, d }));
  if (candidates.length === 0) return null;
  return candidates.reduce((best, c) =>
    Math.abs(diffDays(c, today)) < Math.abs(diffDays(best, today)) ? c : best,
  );
}

function nextWeekday(target: number, today: Ymd): Ymd {
  const current = toDate(today).getDay();
  return addDays(today, (target - current + 7) % 7); // oggi stesso se coincide
}

const DMY_RE = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/;
const DAY_RE = /^\d{1,2}$/;
const ELIDED_DAY_RE = /^l['’](\d{1,2})$/i; // "l'8", "l'11"

function parseDmy(token: string, today: Ymd): Ymd | null {
  const m = DMY_RE.exec(token);
  if (!m) return null;
  let year: number | null = null;
  if (m[3]) year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return dayMonth(Number(m[1]), Number(m[2]), year, today);
}

/** Cerca la prima data nella riga. Restituisce la data e gli indici dei token consumati. */
/** "15", "15esimo", "15°", "15º" → 15 (giorno valido 1–31), altrimenti null. */
export function dayNumber(t: string | undefined): number | null {
  const m = t ? /^(\d{1,2})(?:esimo|°|º)?$/i.exec(t) : null;
  const d = m ? Number(m[1]) : NaN;
  return d >= 1 && d <= 31 ? d : null;
}

function findDate(tokens: string[], today: Ymd, view?: MonthRef): { date: Ymd; used: number[] } | null {
  const phrase = findPhraseDate(tokens, today, view);
  if (phrase) return phrase;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const low = t.toLowerCase();

    if (low in RELATIVE) return { date: addDays(today, RELATIVE[low]), used: [i] };
    if (low in WEEKDAYS) return { date: nextWeekday(WEEKDAYS[low], today), used: [i] };

    const dmy = parseDmy(t, today);
    if (dmy) {
      const used = i > 0 && tokens[i - 1].toLowerCase() === 'il' ? [i - 1, i] : [i];
      return { date: dmy, used };
    }

    // "il giorno 15", "al giorno 15", "giorno 15", "al 15"
    const next = tokens[i + 1]?.toLowerCase();
    if ((low === 'il' || low === 'al') && next === 'giorno' && dayNumber(tokens[i + 2]) !== null) {
      return { date: dayOfMonth(dayNumber(tokens[i + 2])!, today, view), used: [i, i + 1, i + 2] };
    }
    if (low === 'giorno' && dayNumber(tokens[i + 1]) !== null) {
      return { date: dayOfMonth(dayNumber(tokens[i + 1])!, today, view), used: [i, i + 1] };
    }
    if (low === 'al' && dayNumber(tokens[i + 1]) !== null && /^\d/.test(tokens[i + 1]) && tokens[i + 2]?.toLowerCase() !== 'mese') {
      return { date: dayOfMonth(dayNumber(tokens[i + 1])!, today, view), used: [i, i + 1] };
    }
    if (low === 'il' && dayNumber(tokens[i + 1]) !== null && !/^\d{1,2}$/.test(tokens[i + 1])) {
      return { date: dayOfMonth(dayNumber(tokens[i + 1])!, today, view), used: [i, i + 1] };
    }

    if (low === 'il' && i + 1 < tokens.length && DAY_RE.test(tokens[i + 1])) {
      const day = Number(tokens[i + 1]);
      if (day >= 1 && day <= 31) return { date: dayOfMonth(day, today, view), used: [i, i + 1] };
    }

    const el = ELIDED_DAY_RE.exec(t);
    if (el) {
      const day = Number(el[1]);
      if (day >= 1 && day <= 31) return { date: dayOfMonth(day, today, view), used: [i] };
    }
  }
  return null;
}

// ---------- Importi ----------

const NUM = String.raw`\d+(?:[.,]\d+)*`;
// Prefissi/suffissi ammessi attaccati al numero: segno, ~, €, ? finale
const AMOUNT_RE = new RegExp(String.raw`^([-+]?)(~?)(€?)(~?)(${NUM})(€?)(\??)$`);
const RANGE_RE = new RegExp(String.raw`^(~?)(€?)(${NUM})€?[-–/](${NUM})(€?)(\??)$`);
const CURRENCY_WORDS = new Set(['€', 'eur', 'euro']);
const ESTIMATE_WORDS = new Set(['circa', 'ca', 'ca.']);

/**
 * Converte una cifra testuale in centesimi interi, senza passare dai float.
 * Virgola = decimali. Punto = migliaia se seguito da gruppi di 3 cifre ("1.500"), altrimenti decimali ("12.5").
 */
export function parseCents(s: string): number | null {
  let intPart: string;
  let decPart = '';
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    const sep = lastComma > lastDot ? ',' : '.';
    const thousands = sep === ',' ? '.' : ',';
    const [a, b, ...rest] = s.split(sep);
    if (rest.length) return null;
    if (!new RegExp('^\\d{1,3}(\\' + thousands + '\\d{3})*$').test(a)) return null;
    intPart = a.split(thousands).join('');
    decPart = b;
  } else if (lastComma >= 0) {
    const parts = s.split(',');
    if (parts.length !== 2) return null;
    [intPart, decPart] = parts;
  } else if (lastDot >= 0) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      intPart = s.split('.').join('');
    } else {
      const parts = s.split('.');
      if (parts.length !== 2) return null;
      [intPart, decPart] = parts;
    }
  } else {
    intPart = s;
  }

  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(decPart)) return null;
  return Number(intPart) * 100 + Number(decPart.padEnd(2, '0'));
}

interface AmountMatch {
  cents: number; // sempre positivo
  sign: '' | '-' | '+';
  estimate: boolean;
  range: [number, number] | null;
  used: number[];
}

/** Prova a leggere un importo a partire dal token i (eventualmente "30 - 40" su tre token). */
function amountAt(tokens: string[], i: number): AmountMatch | null {
  const t = tokens[i];

  // "+30-50", "+30 - 50": entrata stimata, come "+40" ma con due cifre
  if (/^\+[~≈]?\d/.test(t)) {
    const plain = [...tokens];
    plain[i] = t.slice(1);
    const m = amountAt(plain, i);
    if (m?.range) return { ...m, sign: '+' };
  }

  // "tra 10 e 20", "da 10 a 20"
  const low = t.toLowerCase();
  if ((low === 'tra' || low === 'fra' || low === 'da') && i + 3 < tokens.length) {
    const joiner = tokens[i + 2].toLowerCase();
    if ((low === 'da' ? joiner === 'a' : joiner === 'e') && /^\d/.test(tokens[i + 1])) {
      const a = parseCents(tokens[i + 1].replace(/€$/, ''));
      const b = parseCents(tokens[i + 3].replace(/€$/, ''));
      if (a !== null && b !== null) return rangeMatch(a, b, [i, i + 1, i + 2, i + 3]);
    }
  }

  // "30 - 40" o "10 / 20" con spazi
  if (i + 2 < tokens.length && /^[-–/]$/.test(tokens[i + 1])) {
    const a = /^\d/.test(t) ? parseCents(t.replace(/€$/, '')) : null;
    const b = parseCents(tokens[i + 2].replace(/€$/, ''));
    if (a !== null && b !== null) return rangeMatch(a, b, [i, i + 1, i + 2]);
  }

  const r = RANGE_RE.exec(t);
  if (r) {
    const a = parseCents(r[3]);
    const b = parseCents(r[4]);
    if (a !== null && b !== null) return rangeMatch(a, b, [i]);
  }

  const m = AMOUNT_RE.exec(t);
  if (!m) return null;
  const cents = parseCents(m[5]);
  if (cents === null) return null;
  return {
    cents,
    sign: m[1] as AmountMatch['sign'],
    estimate: Boolean(m[2] || m[4] || m[7]),
    range: null,
    used: [i],
  };
}

function rangeMatch(a: number, b: number, used: number[]): AmountMatch {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return { cents: Math.round((lo + hi) / 2), sign: '', estimate: true, range: [lo, hi], used };
}

/** L'ultimo importo della riga, esclusi i token già usati dalla data. */
/** "alle 15", "alle 9:30", "ore 18", "15:30": ora della spesa (per gli avvisi). Indici usati e "HH:MM". */
function findTime(tokens: string[], skip: Set<number>): { used: number[]; time: string } | null {
  const hm = (t: string) => {
    const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(t.replace(/[,;!]+$/, ''));
    if (!m) return null;
    const h = Number(m[1]);
    const mi = m[2] ? Number(m[2]) : 0;
    return h <= 23 && mi <= 59 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : null;
  };
  for (let i = 0; i < tokens.length; i++) {
    if (skip.has(i)) continue;
    const low = tokens[i].toLowerCase();
    if ((low === 'alle' || low === 'ore' || low === 'verso') && i + 1 < tokens.length && !skip.has(i + 1)) {
      const t = hm(tokens[i + 1]);
      if (t) return { used: [i, i + 1], time: t };
    }
    if (/^\d{1,2}:\d{2}$/.test(tokens[i])) {
      const t = hm(tokens[i]);
      if (t) return { used: [i], time: t };
    }
  }
  return null;
}

function findAmount(tokens: string[], skip: Set<number>): AmountMatch | null {
  // Più numeri nella riga: vince l'ultimo, ma se uno ha "€" o "euro" vince lui ("palestra 30 euro 12" → 30).
  let found: AmountMatch | null = null;
  let withCurrency: AmountMatch | null = null;
  for (let i = 0; i < tokens.length; i++) {
    if (skip.has(i)) continue;
    const m = amountAt(tokens, i);
    if (m && !m.used.some((u) => skip.has(u))) {
      found = m;
      const end = m.used[m.used.length - 1];
      const next = tokens[end + 1]?.toLowerCase();
      if (m.used.some((u) => tokens[u].includes('€')) || (next !== undefined && !skip.has(end + 1) && CURRENCY_WORDS.has(next))) {
        withCurrency = m;
      }
      i = end;
    }
  }
  if (withCurrency) found = withCurrency;
  if (!found) return null;

  // Parole accessorie attaccate all'importo: "circa 50", "50 circa", "~ 50", "50 €", "50 euro"
  const first = found.used[0];
  let last = found.used[found.used.length - 1];
  const prev = tokens[first - 1]?.toLowerCase();
  if (prev !== undefined && !skip.has(first - 1) && (ESTIMATE_WORDS.has(prev) || prev === '~')) {
    found.estimate = true;
    found.used.unshift(first - 1);
  }
  let next = tokens[last + 1]?.toLowerCase();
  if (next !== undefined && !skip.has(last + 1) && CURRENCY_WORDS.has(next)) {
    found.used.push(++last);
    next = tokens[last + 1]?.toLowerCase();
  }
  if (next !== undefined && !skip.has(last + 1) && (ESTIMATE_WORDS.has(next) || next === '?')) {
    found.estimate = true;
    found.used.push(last + 1);
  }
  return found;
}

// ---------- Frasi al posto del segno ----------

type Direction = 'expense' | 'income';
interface Phrase { words: string[]; dir: Direction; pending: boolean }

const P = (text: string, dir: Direction, pending: boolean): Phrase => ({ words: text.split(' '), dir, pending });

// Solo verbi: i nomi ("stipendio", "rimborso") sono ambigui e restano nella descrizione.
const PHRASES: Phrase[] = [
  // entrate ancora da ricevere
  ...['mi devono dare', 'mi deve dare', 'mi devono restituire', 'mi deve restituire', 'mi devono ridare', 'mi deve ridare',
    'devono darmi', 'deve darmi', 'mi devono', 'mi deve', 'devo ricevere', 'devo incassare', 'dovrò ricevere',
    'dovrò incassare', 'riceverò', 'incasserò', 'da ricevere', 'da incassare',
    'mi devono pagare', 'mi deve pagare', 'mi devono rimborsare', 'mi deve rimborsare', 'devo avere', 'dovrei ricevere',
    'mi arriverà', 'mi arriveranno', 'mi spetta', 'mi spettano',
    'mi daranno', 'mi darà', 'mi pagheranno', 'mi pagherà', 'mi rimborseranno', 'mi rimborserà', 'mi restituiranno',
    'mi restituirà', 'dovrebbero darmi', 'dovrebbe darmi', 'dovrebbero pagarmi', 'dobbiamo ricevere', 'dovremo ricevere',
    'aspetto', 'attendo', 'in arrivo', 'entrerà', 'entreranno', 'arriverà lo stipendio', 'arriva lo stipendio',
    'mi verrà accreditato', 'mi verrà accreditata', 'verrà accreditato', 'verrà accreditata', 'mi accrediteranno'].map((t) => P(t, 'income', true)),
  // entrate già ricevute
  ...['mi hanno dato', 'mi ha dato', 'mi hanno restituito', 'mi ha restituito', 'mi hanno ridato', 'mi ha ridato',
    'ho ricevuto', 'ho incassato', 'ho guadagnato', 'ricevuto', 'ricevuti', 'ricevuta', 'incassato', 'incassati',
    'mi hanno pagato', 'mi ha pagato', 'mi hanno rimborsato', 'mi ha rimborsato', 'mi hanno mandato', 'mi ha mandato',
    'mi hanno fatto un bonifico', 'mi ha fatto un bonifico', 'mi è arrivato', 'mi è arrivata', 'mi sono arrivati',
    'ho venduto', 'venduto', 'venduta', 'guadagnato', 'guadagnati', 'ho vinto'].map((t) => P(t, 'income', false)),
  // spese ancora da fare
  ...['devo spendere', 'devo pagare', 'devo dare', 'devo restituire', 'devo ridare', 'devo versare', 'dovrò pagare',
    'dovrò spendere', 'dovrò dare', 'da pagare', 'da dare', 'da restituire', 'da versare',
    'devo comprare', 'dovrò comprare', 'da comprare', 'devo fare', 'devo prenotare', 'devo rinnovare', 'da rinnovare',
    'dovrei pagare', 'dovrei spendere', 'pagherò', 'spenderò', 'comprerò', 'scade',
    // ancora / saldare / acquistare / ordinare
    'devo ancora pagare', 'devo ancora dare', 'devo ancora versare', 'ancora da pagare', 'ancora da dare', 'ancora da saldare',
    'devo saldare', 'da saldare', 'salderò', 'devo acquistare', 'da acquistare', 'acquisterò', 'dovrò acquistare',
    'devo ordinare', 'da ordinare', 'ordinerò', 'devo prendere', 'da prendere', 'dovrò prendere', 'prenderò',
    'devo ricaricare', 'da ricaricare', 'ricaricherò', 'devo prelevare', 'preleverò', 'devo regalare', 'da regalare', 'regalerò',
    'devo rimborsare', 'rimborserò', 'devo anticipare', 'anticiperò', 'da prenotare', 'prenoterò', 'rinnoverò',
    'devo fare il bonifico', 'devo fare un bonifico', 'devo mandare', 'manderò', 'devo prestare', 'presterò',
    // in tanti / al condizionale / desideri
    'dobbiamo pagare', 'dobbiamo comprare', 'dobbiamo dare', 'dobbiamo spendere', 'dovremo pagare', 'dovremo spendere',
    'dovremmo pagare', 'pagheremo', 'spenderemo', 'compreremo', 'dovrei comprare', 'dovrei dare', 'dovrò versare',
    'vorrei comprare', 'voglio comprare', 'vorrei prendere', 'voglio prendere', 'mi serve', 'mi servono',
    'bisogna pagare', 'bisogna comprare', "c'è da pagare", 'c’è da pagare', 'ci sono da pagare',
    // scadenze e addebiti futuri
    'scadrà', 'scadono', 'in scadenza', 'verrà addebitato', 'verrà addebitata', 'mi addebiteranno', 'addebiteranno',
    'mi scaleranno', 'scaleranno', 'mi toglieranno', 'mi prenderanno', 'arriva la bolletta', 'arriverà la bolletta',
    'in programma', 'programmato', 'programmata'].map((t) => P(t, 'expense', true)),
  // spese già fatte
  ...['ho speso', 'ho pagato', 'ho dato', 'ho comprato', 'ho restituito', 'ho versato', 'speso', 'spesi',
    'pagato', 'pagata', 'pagati', 'pagate',
    'ho preso', 'ho fatto', 'ho prestato', 'ho prelevato', 'ho ricaricato', 'ho fatto un bonifico', 'ho mandato',
    'ho regalato', 'comprato', 'comprata', 'comprati', 'comprate', 'prelevato', 'addebitato', 'addebitata'].map((t) => P(t, 'expense', false)),
].sort((a, b) => b.words.length - a.words.length);

const norm = (t: string) => t.toLowerCase().replace(/[.,;:!]+$/, '');

// ---------- Spese fisse ----------

// Ogni quanti mesi si ripete: "ogni mese" = 1, "trimestrale" = 3, "ogni anno" = 12…
const RECURRING: [string[], number][] = ([
  [['tutti', 'i', 'mesi'], 1], [['ogni', 'mese'], 1], [['al', 'mese'], 1], [['mensile'], 1], [['mensilmente'], 1],
  [['fisso'], 1], [['fissa'], 1], [['fissi'], 1], [['fisse'], 1], [['ricorrente'], 1], [['mese', 'per', 'mese'], 1],
  [['di', 'ogni', 'mese'], 1], [['di', 'ogni', 'anno'], 12], [['ogni', 'anno'], 12],
  [['ogni', '2', 'mesi'], 2], [['ogni', 'due', 'mesi'], 2], [['bimestrale'], 2],
  [['ogni', '3', 'mesi'], 3], [['ogni', 'tre', 'mesi'], 3], [['trimestrale'], 3],
  [['ogni', '4', 'mesi'], 4], [['ogni', 'quattro', 'mesi'], 4], [['quadrimestrale'], 4],
  [['ogni', '6', 'mesi'], 6], [['ogni', 'sei', 'mesi'], 6], [['semestrale'], 6],
  [['ogni', 'anno'], 12], [['tutti', 'gli', 'anni'], 12], [['annuale'], 12], [['annualmente'], 12],
  [["all'anno"], 12], [['all’anno'], 12], [['al', 'anno'], 12],
] as [string[], number][]).sort((a, b) => b[0].length - a[0].length);

const NO_DATE: string[][] = [['s.d.'], ['s.d'], ['sd'], ['senza', 'data'], ['data', 'da', 'definire'], ['data', 'da', 'decidere']];

/** Indici delle parole "senza data", se ci sono. */
function findNoDate(tokens: string[]): number[] | null {
  const low = tokens.map((t) => t.toLowerCase().replace(/[,;:!]+$/, ''));
  for (let i = 0; i < low.length; i++) {
    for (const words of NO_DATE) {
      if (words.every((w, k) => low[i + k] === w)) return words.map((_, k) => i + k);
    }
  }
  return null;
}

const NUM_WORDS: Record<string, number> = {
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
};
const PERIOD_WORDS: Record<string, number> = { bimestre: 2, trimestre: 3, quadrimestre: 4, semestre: 6 };

/** "15" → 15 (giorno del mese valido), altrimenti null. */
const asDay = (t: string | undefined) => dayNumber(t);
/** "3" o "tre" → 3 (mesi), altrimenti null. */
const asCount = (t: string | undefined) => (t ? (/^\d{1,2}$/.test(t) ? +t : NUM_WORDS[t] ?? null) : null);

// Giorni detti a parole: "il primo di ogni mese", "ogni fine mese"… (31 = ultimo giorno del mese)
const DAY_PHRASES: [string[], number][] = ([
  [['il', 'primo', 'di', 'ogni', 'mese'], 1], [['ogni', 'primo', 'del', 'mese'], 1], [['ogni', 'inizio', 'mese'], 1],
  [['ogni', 'inizio', 'del', 'mese'], 1], [['all\'inizio', 'di', 'ogni', 'mese'], 1],
  [['ogni', 'fine', 'mese'], 31], [['ogni', 'fine', 'del', 'mese'], 31], [['a', 'fine', 'di', 'ogni', 'mese'], 31],
  [['alla', 'fine', 'di', 'ogni', 'mese'], 31], [['l\'ultimo', 'di', 'ogni', 'mese'], 31],
  [['l’ultimo', 'di', 'ogni', 'mese'], 31], [['ogni', 'ultimo', 'del', 'mese'], 31],
] as [string[], number][]).sort((a, b) => b[0].length - a[0].length);

/**
 * Parole che dicono "si ripete": indici usati, ogni quanti mesi e (se detto) il giorno.
 * Esempi: "ogni mese", "di ogni mese", "ogni 3 mesi", "ogni trimestre", "ogni 15 del mese", "tutti i 15",
 * "il primo di ogni mese", "ogni fine mese", "ogni anno", "ricorrente".
 */
function findRecurring(tokens: string[]): { used: number[]; every: number; day?: number; unit?: 'week' } | null {
  const low = tokens.map(norm);
  const idx = (from: number, n: number) => Array.from({ length: n }, (_, k) => from + k);
  for (let i = 0; i < low.length; i++) {
    // settimanali: "ogni settimana", "settimanale", "ogni 2 settimane", "ogni 15 giorni"
    if (low[i] === 'ogni' && low[i + 1] === 'settimana') return { used: idx(i, 2), every: 1, unit: 'week' };
    if (low[i] === 'settimanale' || low[i] === 'settimanalmente') return { used: [i], every: 1, unit: 'week' };
    if (low[i] === 'ogni' && (low[i + 1] === '2' || low[i + 1] === 'due') && low[i + 2] === 'settimane') return { used: idx(i, 3), every: 2, unit: 'week' };
    if (low[i] === 'ogni' && (low[i + 1] === '15' || low[i + 1] === 'quindici') && low[i + 2] === 'giorni') return { used: idx(i, 3), every: 2, unit: 'week' };
    if (low[i] === 'bisettimanale') return { used: [i], every: 2, unit: 'week' };
    // "ogni 15 del mese", "ogni 15 di ogni mese"
    if (low[i] === 'ogni' && asDay(low[i + 1]) && low[i + 2] === 'del' && low[i + 3] === 'mese') {
      return { used: idx(i, 4), every: 1, day: asDay(low[i + 1])! };
    }
    if (low[i] === 'ogni' && asDay(low[i + 1]) && low[i + 2] === 'di' && low[i + 3] === 'ogni' && low[i + 4] === 'mese') {
      return { used: idx(i, 5), every: 1, day: asDay(low[i + 1])! };
    }
    // "15 di ogni mese" (anche "il/al/giorno 15 di ogni mese": quelle parole le prende la data)
    if (asDay(low[i]) && low[i + 1] === 'di' && low[i + 2] === 'ogni' && low[i + 3] === 'mese') {
      return { used: idx(i, 4), every: 1, day: asDay(low[i])! };
    }
    // "ogni giorno 15" = il 15 di ogni mese
    if (low[i] === 'ogni' && low[i + 1] === 'giorno' && asDay(low[i + 2])) {
      return { used: idx(i, 3), every: 1, day: asDay(low[i + 2])! };
    }
    // "tutti i 15 (del mese)"
    if (low[i] === 'tutti' && low[i + 1] === 'i' && asDay(low[i + 2])) {
      const n = low[i + 3] === 'del' && low[i + 4] === 'mese' ? 5 : 3;
      return { used: idx(i, n), every: 1, day: asDay(low[i + 2])! };
    }
    // "ogni 2/due mesi" (da 2 a 12)
    const c = low[i] === 'ogni' ? asCount(low[i + 1]) : null;
    if (c !== null && c >= 2 && c <= 12 && low[i + 2] === 'mesi') return { used: idx(i, 3), every: c };
    // "ogni trimestre"
    if (low[i] === 'ogni' && PERIOD_WORDS[low[i + 1]]) return { used: idx(i, 2), every: PERIOD_WORDS[low[i + 1]] };
    // "ogni 15" da solo = il 15 di ogni mese (non "ogni 15 mesi", gestito sopra)
    if (low[i] === 'ogni' && asDay(low[i + 1]) && low[i + 2] !== 'mesi' && low[i + 2] !== 'mese') {
      return { used: idx(i, 2), every: 1, day: asDay(low[i + 1])! };
    }
    for (const [words, day] of DAY_PHRASES) {
      if (words.every((w, k) => low[i + k] === w)) return { used: idx(i, words.length), every: 1, day };
    }
  }
  for (let i = 0; i < low.length; i++) {
    for (const [words, every] of RECURRING) {
      if (words.every((w, k) => low[i + k] === w)) return { used: words.map((_, k) => i + k), every };
    }
  }
  return null;
}

/** Prima frase riconosciuta nella riga, con gli indici dei token da togliere dalla descrizione. */
function findPhrase(tokens: string[]): { phrase: Phrase; used: number[] } | null {
  const low = tokens.map(norm);
  for (let i = 0; i < low.length; i++) {
    for (const ph of PHRASES) {
      if (ph.words.every((w, k) => low[i + k] === w)) {
        return { phrase: ph, used: ph.words.map((_, k) => i + k) };
      }
    }
  }
  return null;
}

// ---------- Entry point ----------

/**
 * today: data di riferimento per "domani", "sabato", ecc.
 * view: mese mostrato a schermo; se diverso da quello di today, una riga senza data va al giorno 1 di quel mese.
 */
export function parseLine(input: string, today: Date = new Date(), view?: MonthRef): ParsedLine {
  // Segni di grassetto/corsivo (**parola**) non contano per il significato: li tolgo, ma salvo il testo originale.
  const raw = stripMarks(input);
  const t = fromDate(today);
  const fallback: Ymd = view && (view.y !== t.y || view.m !== t.m) ? { y: view.y, m: view.m, d: 1 } : t;
  const tokens = raw.trim().split(/\s+/).filter(Boolean);

  const dateHit = findDate(tokens, t, view);
  const skip = new Set(dateHit?.used ?? []);
  // Categoria: la prima parola con "#" davanti.
  let tag: string | null = null;
  tokens.forEach((tok, i) => {
    const m = /^#([\p{L}][\p{L}\p{N}_-]*)$/u.exec(tok);
    if (!m) return;
    skip.add(i);
    tag ??= m[1].toLowerCase();
  });
  // "s.d.", "sd", "senza data", "data da definire": il giorno non lo so ancora
  const noDateUsed = findNoDate(tokens);
  noDateUsed?.forEach((i) => skip.add(i));
  const recurringHit = findRecurring(tokens);
  recurringHit?.used.forEach((i) => skip.add(i));
  if (recurringHit) {
    // Altre parole di ricorrenza rimaste ("fitto mensile 400 ogni 20 del mese"): non fanno parte del nome.
    const low = tokens.map(norm);
    for (const [words] of RECURRING) {
      for (let i = 0; i + words.length <= low.length; i++) {
        if (words.every((w, k) => low[i + k] === w)) words.forEach((_, k) => skip.add(i + k));
      }
    }
    // Parole di collegamento rimaste in testa o in coda al nome ("ogni 30 di palestra" → "palestra").
    const LINK = new Set(['di', 'del', 'della', 'il', 'al', 'per', 'e']);
    const kept = tokens.map((_, i) => i).filter((i) => !skip.has(i));
    while (kept.length && LINK.has(low[kept[0]])) skip.add(kept.shift()!);
    while (kept.length && LINK.has(low[kept[kept.length - 1]])) skip.add(kept.pop()!);
  }
  // "ogni 15 del mese", "il primo di ogni mese"…: il giorno detto nella ricorrenza vale come data.
  const recurringDate = !dateHit && recurringHit?.day ? dayOfMonth(recurringHit.day, t, view) : null;
  const phraseHit = findPhrase(tokens);
  phraseHit?.used.forEach((i) => skip.add(i));
  const timeHit = findTime(tokens, skip);
  timeHit?.used.forEach((i) => skip.add(i));
  const amount = findAmount(tokens, skip);

  if (!amount) {
    // Niente importo: è una nota semplice, fuori dai totali.
    return {
      raw: input,
      kind: 'note',
      // Nota fissa ("ogni 15 del mese regali"): tolgo le parole di data e ricorrenza; nota normale: il testo com'è.
      description: recurringHit ? tokens.filter((_, i) => !skip.has(i)).join(' ') : raw.trim(),
      amountCents: null,
      isEstimate: false,
      rangeCents: null,
      date: toIso(dateHit ? dateHit.date : recurringDate ?? fallback),
      hasExplicitDate: recurringHit !== null && (Boolean(dateHit) || recurringDate !== null),
      pending: false,
      tag: recurringHit ? tag : null,
      // ricorrenza senza importo: diventa un promemoria fisso (↻, notifica, fuori dai totali)
      recurring: recurringHit !== null,
      every: recurringHit?.every ?? 1,
      unit: recurringHit?.unit ?? 'month',
      time: timeHit?.time ?? null,
      noDate: noDateUsed !== null,
    };
  }

  amount.used.forEach((i) => skip.add(i));
  const description = tokens.filter((_, i) => !skip.has(i)).join(' ');

  // "saldo 2.340" = quanto c'è davvero sul conto quel giorno.
  // "+" davanti = entrata (soldi in più), "-" davanti = spesa (soldi in meno);
  // senza segno decide la frase ("mi devono dare", "ho speso"…); di default è una spesa.
  const isBalance = norm(tokens[0] ?? '') === 'saldo';
  const kind: LineKind = isBalance ? 'balance'
    : amount.sign === '+' ? 'income'
    : amount.sign === '-' ? 'expense'
    : phraseHit?.phrase.dir ?? 'expense';
  // Range "50-60": niente media, conta lo scenario prudente (spesa più alta, entrata più bassa).
  const base = amount.range ? (kind === 'income' ? amount.range[0] : amount.range[1]) : amount.cents;
  const signed = isBalance ? (amount.sign === '-' ? -base : base)
    : kind === 'income' ? -base : base;

  return {
    raw: input,
    kind,
    description,
    amountCents: signed,
    isEstimate: amount.estimate,
    rangeCents: amount.range,
    date: toIso(dateHit ? dateHit.date : recurringDate ?? fallback),
    hasExplicitDate: Boolean(dateHit) || recurringDate !== null,
    pending: !isBalance && Boolean(phraseHit?.phrase.pending),
    tag,
    recurring: !isBalance && recurringHit !== null,
    every: !isBalance && recurringHit ? recurringHit.every : 1,
    unit: !isBalance && recurringHit?.unit ? recurringHit.unit : 'month',
    time: timeHit?.time ?? null,
    noDate: noDateUsed !== null,
  };
}
