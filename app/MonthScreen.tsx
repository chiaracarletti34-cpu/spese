// La pagina del mese: titolo con ‹ › e sotto una spesa per riga, come una nota.
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActionSheetIOS,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MonthHeader from '../components/MonthHeader';
import LineRow from '../components/LineRow';
import Totals from '../components/Totals';
import DetailSheet from '../components/DetailSheet';
import RepeatMenu, { type RepeatPick } from '../components/RepeatMenu';
import ReminderMenu from '../components/ReminderMenu';
import { getReminderConfig, rescheduleAll, setReminderConfig } from '../lib/notifications';
import type { ReminderConfig } from '../lib/reminders';
import {
  deleteLine, ensureSeries, getBalance, getLines, getSeriesInfo, setBalance, setSeriesRule, stopSeries, insertLine, monthKey, syncSeries, updateLineText, updateSeriesCopyText, type Line, type SeriesInfo,
} from '../db';
import { addMonths, monthOf } from '../lib/months';
import { parseLine, type MonthRef } from '../lib/parser';
import { isPlanned, todayIso } from '../lib/status';
import { monthTotals } from '../lib/totals';
import { formatShortDate } from '../lib/format';
import { monthBreakdown, type Which } from '../lib/breakdown';
import { balanceAtEnd, parseBalance } from '../lib/balance';
import { customRule, type CustomUnit } from '../lib/repeat';

const DETAIL_TITLE: Record<Which, string> = { spent: 'Speso', toPay: 'Da pagare', total: 'Totale' };

/** "2026-12-19" → data locale a mezzogiorno (niente problemi di fuso). */
const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/**
 * Righe della pagina, con le ripetizioni delle spese fisse già messe.
 * Le ripetizioni si preparano almeno fino al mese prossimo (servono anche per le notifiche).
 */
function loadPage(key: string): Line[] {
  const next = monthKey(addMonths(monthOf(new Date()), 1));
  ensureSeries(key > next ? key : next);
  return getLines(key);
}

/** Riga mostrata quando la pagina è vuota: si salva appena si scrive qualcosa. */
const DRAFT_ID = 0;

/** Riga a schermo; k = chiave fissa per la riga nata dalla bozza. */
type Shown = Line & { k?: string };
type TextInputRef = ComponentRef<typeof TextInput>;

export default function MonthScreen() {
  const dark = useColorScheme() === 'dark';
  const colors = dark
    ? { bg: '#000000', text: '#FFFFFF', dim: '#8E8E93', line: '#38383A', accent: '#0A84FF' }
    : { bg: '#FFFFFF', text: '#000000', dim: '#8E8E93', line: '#C6C6C8', accent: '#007AFF' };

  const [month, setMonth] = useState<MonthRef>(() => monthOf(new Date()));
  const [now, setNow] = useState(() => new Date());
  // Numero toccato in alto: apre il foglio col dettaglio.
  const [detail, setDetail] = useState<Which | null>(null);
  // Spesa fissa di cui è aperto il menu del ↻.
  const [repeatFor, setRepeatFor] = useState<(SeriesInfo & { seriesId: number }) | null>(null);
  // Menu della campanella aperto (con l'impostazione attuale).
  const [reminder, setReminder] = useState<ReminderConfig | null>(null);
  const [balance, setBalanceState] = useState<number | null>(() => getBalance());
  const key = monthKey(month);
  const [lines, setLines] = useState<Shown[]>(() => loadPage(key));
  const [loadedKey, setLoadedKey] = useState(key);
  if (loadedKey !== key) {
    // Cambio mese: carico le righe della nuova pagina.
    setLoadedKey(key);
    setLines(loadPage(key));
  }
  const inputs = useRef(new Map<number, TextInputRef>());
  // Riga su cui mettere il cursore appena compare.
  const focusNext = useRef<number | null>(null);
  const setFocusId = (id: number) => {
    focusNext.current = id;
  };

  // Tornando nell'app (magari il giorno dopo) le previste scadute diventano pagate.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setNow(new Date());
        rescheduleAll();
      }
    });
    rescheduleAll();
    return () => sub.remove();
  }, []);

  const shown: Shown[] = lines.length
    ? lines
    : [{ id: DRAFT_ID, month: key, pos: 0, text: '', written: todayIso(now), seriesId: null, k: 'draft' }];

  const change = useCallback(
    (line: Line, text: string) => {
      const written = todayIso(new Date());
      if (line.id === DRAFT_ID) {
        const saved = insertLine(key, 0, text, written);
        // Stessa chiave della bozza: la tastiera non si chiude mentre si scrive.
        setLines([{ ...saved, k: 'draft' }]);
        return;
      }
      if (line.seriesId !== null) {
        // Spesa fissa: tiene il suo giorno, cambia solo il testo.
        updateSeriesCopyText(line.id, text);
        setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, text } : l)));
        return;
      }
      updateLineText(line.id, text, written);
      setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, text, written } : l)));
    },
    [key],
  );

  const addBelow = (index: number) => {
    const written = todayIso(new Date());
    if (!lines.length) {
      // Invio sulla pagina vuota: salvo la riga vuota e ne apro un'altra sotto.
      const first = insertLine(key, 0, '', written);
      const second = insertLine(key, 1, '', written);
      setLines([first, second]);
      setFocusId(second.id);
      return;
    }
    const saved = insertLine(key, index + 1, '', written);
    setLines(getLines(key));
    setFocusId(saved.id);
  };

  const removeEmpty = (index: number) => {
    if (index === 0 || !lines.length) return; // la prima riga resta
    deleteLine(lines[index].id, todayIso(new Date()));
    const prev = lines[index - 1];
    setLines(getLines(key));
    setFocusId(prev.id);
    rescheduleAll();
  };

  /** Finito di scrivere una riga: se dice "ogni mese"… diventa fissa (o smette di esserlo). */
  const endEdit = (l: Line) => {
    if (l.id === DRAFT_ID) return;
    const cur = lines.find((x) => x.id === l.id);
    if (!cur) return;
    const p = parseLine(cur.text, fromIso(cur.written), month);
    syncSeries(cur, { recurring: p.recurring, every: p.every, unit: p.unit ?? 'month', date: p.date }, todayIso(new Date()));
    setLines(loadPage(key));
    rescheduleAll();
  };

  /** Data della riga ("05/12"), solo se ha un importo. */
  const dateOf = (l: Line) => {
    const p = parseLine(l.text, fromIso(l.written), month);
    return p.amountCents === null ? null : formatShortDate(p.date);
  };

  const colorOf = (l: Line) =>
    isPlanned(parseLine(l.text, fromIso(l.written), month), now) ? colors.dim : colors.text;

  const totals = monthTotals(lines, month, now);

  /** Saldo a fine del mese guardato; solo da questo mese in avanti e se il saldo c'è. */
  const atEnd = () => {
    const cur = monthOf(now);
    if (balance === null || key < monthKey(cur)) return null;
    const pages = [];
    for (let m = cur; monthKey(m) <= key; m = addMonths(m, 1)) {
      pages.push({ view: m, lines: monthKey(m) === key ? lines : getLines(monthKey(m)) });
    }
    return balanceAtEnd(balance, pages, now);
  };

  const openRepeat = (seriesId: number) => {
    const info = getSeriesInfo(seriesId);
    if (info) setRepeatFor({ ...info, seriesId });
  };

  const pickRepeat = (p: RepeatPick) => {
    if (!repeatFor) return;
    const { seriesId, every } = repeatFor;
    const today = todayIso(new Date());
    setRepeatFor(null);
    if (p.kind === 'custom') {
      // Dopo la chiusura del menu: prima ogni quante settimane/mesi/anni, poi il numero.
      setTimeout(() => askCustom(seriesId, every), 400);
      return;
    }
    if (p.kind === 'rule') setSeriesRule(seriesId, p.rule.every, p.rule.unit, today);
    else stopSeries(seriesId, today, p.kind === 'stop');
    setLines(loadPage(key));
    rescheduleAll();
  };

  const askCustom = (seriesId: number, every: number) => {
    const units: CustomUnit[] = ['week', 'month', 'year'];
    const words = ['settimane', 'mesi', 'anni'];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Ripeti ogni…', options: ['Settimane', 'Mesi', 'Anni', 'Annulla'], cancelButtonIndex: 3 },
      (i) => {
        if (i > 2) return;
        Alert.prompt(
          'Personalizza',
          `Ogni quanti ${words[i]}?`,
          [
            { text: 'Annulla', style: 'cancel' },
            {
              text: 'Salva',
              onPress: (v?: string) => {
                const rule = customRule(v ?? '', units[i]);
                if (!rule) {
                  Alert.alert('Numero non valido', 'Scrivi un numero da 1 a 99');
                  return;
                }
                setSeriesRule(seriesId, rule.every, rule.unit, todayIso(new Date()));
                setLines(loadPage(key));
                rescheduleAll();
              },
            },
          ],
          'plain-text',
          String(units[i] === 'year' ? Math.max(1, Math.round(every / 12)) : every),
          'number-pad',
        );
      },
    );
  };

  const editBalance = () => {
    Alert.prompt(
      'Saldo sul conto',
      'Quanto hai adesso sul conto?',
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Salva',
          onPress: (v?: string) => {
            const t = (v ?? '').trim();
            const cents = t === '' ? null : parseBalance(t);
            if (t !== '' && cents === null) {
              Alert.alert('Importo non valido', 'Scrivi per esempio 1.200,50');
              return;
            }
            setBalance(cents);
            setBalanceState(cents);
          },
        },
      ],
      'plain-text',
      balance === null ? '' : (balance / 100).toFixed(2).replace('.', ','),
      'numbers-and-punctuation',
    );
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <MonthHeader
            month={month}
            color={colors.text}
            dim={colors.dim}
            onPrev={() => setMonth((v) => addMonths(v, -1))}
            onNext={() => setMonth((v) => addMonths(v, 1))}
            onBell={() => setReminder(getReminderConfig())}
          />
          <Totals
            totals={totals}
            color={colors.text}
            dim={colors.dim}
            line={colors.line}
            onPress={setDetail}
          />
          {shown.map((l, i) => (
            <LineRow
              key={l.k ?? l.id}
              ref={(r) => {
                if (!r) {
                  inputs.current.delete(l.id);
                  return;
                }
                inputs.current.set(l.id, r);
                if (focusNext.current === l.id) {
                  focusNext.current = null;
                  r.focus();
                }
              }}
              text={l.text}
              color={colorOf(l)}
              onChangeText={(t) => change(l, t)}
              onSubmit={() => addBelow(i)}
              onBackspaceEmpty={() => removeEmpty(i)}
              onEndEdit={() => endEdit(l)}
              fixed={l.seriesId !== null}
              onRepeatPress={() => l.seriesId !== null && openRepeat(l.seriesId)}
              dim={colors.dim}
              date={dateOf(l)}
            />
          ))}
          {/* Tocco sotto l'ultima riga: si scrive lì, come in Note. */}
          <Pressable
            style={styles.rest}
            onPress={() => inputs.current.get(shown[shown.length - 1].id)?.focus()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      <ReminderMenu
        config={reminder}
        onChange={(c) => {
          setReminder(c);
          setReminderConfig(c);
        }}
        onClose={() => setReminder(null)}
        dark={dark}
        colors={colors}
      />
      <RepeatMenu
        current={repeatFor}
        onPick={pickRepeat}
        onClose={() => setRepeatFor(null)}
        colors={colors}
      />
      <DetailSheet
        title={detail && DETAIL_TITLE[detail]}
        total={detail ? totals[detail] : 0}
        groups={detail ? monthBreakdown(lines, month, now, detail) : []}
        onClose={() => setDetail(null)}
        balance={detail === 'total' ? { value: balance, atEnd: atEnd(), onEdit: editBalance } : undefined}
        colors={colors}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 8 },
  rest: { flexGrow: 1, minHeight: 200 },
});
