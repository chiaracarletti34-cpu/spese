// L'unica schermata: una nota per mese. Scrivo, premo invio, la riga è salvata.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert, Animated, AppState, Dimensions, FlatList, Keyboard, PanResponder, Platform,
  Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import {
  createRecurring, plannedForCalendar, setPositions, removeRecurrence, setDate, plannedFromIds, type CalendarItem, settleFixed, deleteBalances, deleteLine, allLines, trashLine, restoreFromTrash, getClosedTags, setTagClosed, moveLines, snapshot, restoreSnapshot, ensureRecurring, listRecurring, stopRecurring, updateRecurring,
  type RecurringRule, getSetting, setSetting, getLine, getRuleReminder, plannedOfRule, upcomingPlanned, setCheckbox, settlePlanned, setLineReminder, setRuleReminder, getTagColors, hasBalance, insertBalance, setInForecast, setTagColor, insertBlank, setCounts, settleEstimates, renameTag, clearPosition, clearTag, applyTagTitle, deleteTagTitle, getTagTitles, tagTitleDate, insertLine, setCreatedAt, listMonth, listMovements, monthSummaries, restoreLine, setExactAmount, setStatus,
  updateLine, type Line, type MonthSummary, setLineStyle, setRuleSchedule, nextDateOfRule, hasDeletedAfter, ruleDay, takeDropped, twinsOf, snapshotRule, startRuleFrom,
} from '../db';
import { AccountSheet } from '../components/AccountSheet';
import { NotificationsSheet } from '../components/NotificationsSheet';
import { AlertMenu, type MenuItem } from '../components/AlertMenu';
import { DayPicker } from '../components/DayPicker';
import { CustomAlertSheet } from '../components/CustomAlertSheet';
import { CustomRepeatSheet } from '../components/CustomRepeatSheet';
import { RichInput, type RichApi } from '../components/RichInput';
import { nextCounts } from '../lib/estimate';
import { ALERT_OPTIONS, alertLabel, defaultAlerts, parseLineAlerts, startOf, type LineAlerts } from '../lib/alerts';
import { getReminderConfig, setReminderConfig } from '../lib/settings';
import { GroupHeader } from '../components/GroupHeader';
import { FixedSheet } from '../components/FixedSheet';
import { RepeatSheet, type RepeatTarget } from '../components/RepeatSheet';
import { NO_DAY, REPEAT_OPTIONS, instanceDate, instanceRaw, isStandardRepeat, labelOf, ruleLabel, ymAdd, ymOf, type Unit } from '../lib/recurring';
import { CalendarSheet } from '../components/CalendarSheet';
import type { AddKind, AddResult } from '../components/AddExpense';
import { DetailSheet, matchesDetail, type DetailKind } from '../components/DetailSheet';
import { balanceAt, balanceItems, type Movement } from '../lib/balance';
import { LineRow } from '../components/LineRow';
import { MonthHeader, type MonthPosition } from '../components/MonthHeader';
import { Toast } from '../components/Toast';
import { currentMonth, monthEnd, monthOf, sameMonth, shiftMonth, todayIso } from '../lib/dates';
import { fixedStartDate, spentDate, reparse, statusAfterEdit, statusForNew } from '../lib/entries';
import { formatEuro, formatLineAmount, formatMonth, formatNumber, formatShortDate, monthName } from '../lib/format';
import { TourBubble } from '../components/TourBubble';
import { lessonAtOpening, setTourTarget, startLesson, tourActive, tourDid } from '../lib/tour';
import { cancelReminder, onReminderOpened, resyncAll, syncReminder } from '../lib/notifications';
import { coveredBottom } from '../lib/keyboard';
import { rawWithAmount } from '../lib/reminder';
import { parseLine, type MonthRef, type ParsedLine } from '../lib/parser';
import { byDate, clampGroup, clampSlot, dropGroup, dropLines, movingWith, withoutTag } from '../lib/reorder';
import { hasLineBreak, splitPasted } from '../lib/paste';
import { monthTotals } from '../lib/totals';
import { textStyleFor, type StyleKey } from '../lib/textStyle';
import { stripMarks } from '../lib/rich';

/** Id della barra sopra la tastiera (grassetto, corsivo…). */
/** Altezza della barra sopra la tastiera. */
const BAR_H = 47;
import { followsTitle, isFixedTitle, parseTagTitle, parseTitleEdit, type TagTitle } from '../lib/tagTitle';
import { isBlank } from '../lib/blank';
import { bottomTag, groupLines, hideClosed, tagLabel, type ListItem } from '../lib/tags';
import { useTheme } from '../lib/theme';

interface ToastState { message: string; actionLabel?: string; onAction?: () => void }

const TOAST_MS = 4000;
/** Torno sull'app dopo almeno mezz'ora: per il tutorial è una nuova apertura. */
const AWAY_MS = 30 * 60 * 1000;
const NONE: ReadonlySet<number> = new Set();
/** "2026-12" */
const ymOfMonth = (m: MonthRef) => `${m.y}-${String(m.m).padStart(2, '0')}`;

export default function NoteScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState<MonthRef>(currentMonth);
  const [today, setToday] = useState(todayIso);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  // Tastiera aperta (keyboardUp) e quanto copre in fondo (keyboardHeight): sopra ci sta la barra B I U S
  const [keyboard, setKeyboard] = useState<number | null>(null);
  const keyboardUp = keyboard !== null;
  const rootBox = useRef<ComponentRef<typeof View>>(null);
  const [box, setBox] = useState({ w: 0, h: 0, full: 0 }); // full = altezza senza tastiera
  const keyboardHeight = keyboard === null ? 0 : coveredBottom({ ios: Platform.OS === 'ios', keyboard, inset: insets.bottom, full: box.full, now: box.h });
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [summaries, setSummaries] = useState<MonthSummary[]>([]);
  const [calPlanned, setCalPlanned] = useState<CalendarItem[]>([]);
  const [detail, setDetail] = useState<DetailKind | null>(null);
  const [prevLines, setPrevLines] = useState<Line[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [hasAccount, setHasAccount] = useState(hasBalance);
  const [rules, setRules] = useState<RecurringRule[]>(() => listRecurring());
  const [fixedOpen, setFixedOpen] = useState(false);
  const [tagColors, setTagColors] = useState<Record<string, string>>(() => getTagColors());
  const [closedTags, setClosedTags] = useState<ReadonlySet<string>>(new Set());
  const [tagTitles, setTagTitles] = useState<ReadonlyMap<string, string | null>>(new Map());
  const listRef = useRef<FlatList<ListItem<Line>>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ---- Annulla e ripeti: dopo ogni modifica tengo com'era tutto prima (fino a 30 passi, finché l'app resta aperta) ----
  type Step = { state: string; month: MonthRef };
  const history = useRef({
    now: null as string | null, past: [] as Step[], future: [] as Step[],
    timer: undefined as ReturnType<typeof setTimeout> | undefined, auto: false,
  });
  const [canStep, setCanStep] = useState({ undo: false, redo: false });
  const monthNow = useRef(month);
  monthNow.current = month;
  const flushStep = () => {
    const h = history.current;
    if (h.timer === undefined) return;
    clearTimeout(h.timer);
    h.timer = undefined;
    const state = snapshot();
    if (h.now !== null && !h.auto && state !== h.now) {
      const step = { state: h.now, month: monthNow.current };
      if (h.past[h.past.length - 1]?.state === state) {
        // "Annulla" dell'avviso: è un passo indietro, non una modifica nuova
        h.past.pop();
        h.future.push(step);
      } else {
        h.past = [...h.past, step].slice(-30);
        h.future = [];
      }
    }
    h.now = state;
    h.auto = false;
    setCanStep({ undo: h.past.length > 0, redo: h.future.length > 0 });
  };
  /** auto = l'app si è aggiornata da sola (cambio mese, fisse generate): non è un passo da annullare. */
  const markStep = (auto: boolean) => {
    const h = history.current;
    h.auto ||= auto;
    if (h.timer === undefined) h.timer = setTimeout(flushStep, 0);
  };
  useEffect(() => () => clearTimeout(history.current.timer), []);

  const load = useCallback(() => {
    settleFixed(todayIso());
    settlePlanned(todayIso()); // arrivato il giorno, una prevista conta come fatta
    settleEstimates();
    setLines(listMonth(month));
    setTagTitles(getTagTitles(ymOfMonth(month)));
    setClosedTags(getClosedTags(ymOfMonth(month)));
    setMovements(listMovements());
  }, [month]);
  const reload = useCallback(() => {
    load();
    markStep(false);
  }, [load]);
  useEffect(() => {
    load();
    markStep(true);
  }, [load]);

  // Righe senza categoria prima, poi un titolo per ogni "#categoria".
  const items = useMemo(() => groupLines(lines, NONE, tagColors, tagTitles), [lines, tagColors, tagTitles]);
  // Fisse "senza data" (s.d.)
  const noDayRules = useMemo(() => new Set(rules.filter((r) => r.day === NO_DAY).map((r) => r.id)), [rules]);

  // Se l'app resta aperta oltre la mezzanotte, "oggi" si aggiorna quando torno sull'app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setToday(todayIso());
        load();
        markStep(true);
      }
    });
    return () => sub.remove();
  }, [load]);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setKeyboard(Platform.OS === 'ios' && !e.endCoordinates.height ? null : e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(null));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const showToast = useCallback((t: ToastState) => {
    clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  /** Programma/aggiorna la notifica; se il permesso è negato lo dico una volta sola. */
  const sync = useCallback(async (id: number) => {
    const r = await syncReminder(id);
    if (r === 'denied') showToast({ message: 'Notifiche disattivate: attivale da Impostazioni' });
  }, [showToast]);

  /**
   * Spese fisse: genero le righe previste fino al mese che sto guardando (almeno fino al prossimo),
   * così compaiono da sole e hanno le loro notifiche.
   */
  const refreshFixed = useCallback(() => {
    const ym = `${month.y}-${String(month.m).padStart(2, '0')}`;
    const next = ymAdd(ymOf(todayIso()), 1);
    takeDropped().forEach((l) => cancelReminder(l)); // righe doppie tolte: via anche le notifiche
    const ids = ensureRecurring(ym > next ? ym : next);
    ids.forEach((id) => sync(id));
    setRules(listRecurring());
    if (ids.length) reload();
  }, [month, sync, reload]);
  useEffect(refreshFixed, [refreshFixed]);

  // ---- Tutorial: una lezione a ogni apertura, per le prime 4; chi ha già delle spese non lo vede ----
  const openLesson = (n: number) => startLesson(n, !listMonth(currentMonth()).some((l) => l.recurringId === null && !isBlank(l)));
  useEffect(() => {
    const opening = () => {
      if (tourActive()) return;
      const { lesson, save } = lessonAtOpening(getSetting('tour'), allLines().length > 0);
      setSetting('tour', save);
      if (lesson !== null) openLesson(lesson);
    };
    const first = setTimeout(opening, 700);
    let left = 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') left = Date.now();
      else if (s === 'active' && left && Date.now() - left > AWAY_MS) opening();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Punti che cambiano con la nota: la riga nuova, la prima voce che si può spostare, l'ultimo titolo
  useEffect(() => {
    setTourTarget('input', () => inputRef.current);
    setTourTarget('row', () => {
      const l = listData.find((it) => it.type === 'line' && it.line.recurringId === null && !isBlank(it.line));
      return l?.type === 'line' ? rowRefs.current.get(l.line.id) : null;
    });
    setTourTarget('header', () => {
      const h = listData.filter((it) => it.type === 'header').pop();
      return h?.type === 'header' ? headRefs.current.get(h.tag) : null;
    });
  });

  // All'apertura riallineo le notifiche di tutte le previste future.
  useEffect(() => {
    resyncAll(plannedFromIds(todayIso())).catch(() => {});
  }, []);

  // Tocco su una notifica → mese giusto e riga evidenziata.
  useEffect(() => onReminderOpened(({ lineId, date }) => {
    setEditingId(null);
    setMonth(monthOf(date));
    setHighlightId(lineId);
  }), []);

  useEffect(() => {
    if (highlightId === null) return;
    const index = hideClosed(items, closedTags).filter((it) => it.type !== 'fixedHeader')
      .findIndex((it) => it.type === 'line' && it.line.id === highlightId);
    if (index < 0) {
      // È dentro una categoria chiusa: la riapro
      const l = lines.find((x) => x.id === highlightId);
      if (l?.tag && closedTags.has(l.tag)) reveal(l.tag);
      return;
    }
    requestAnimationFrame(() => listRef.current?.scrollToIndex({ index, viewPosition: 0.4, animated: true }));
    const t = setTimeout(() => setHighlightId(null), 2500);
    return () => clearTimeout(t);
  }, [highlightId, items, closedTags]);

  /** Freccina del titolo: chiude o riapre la categoria in questo mese. */
  const toggleClosed = (tag: string, closed: boolean) => {
    setTagClosed(ymOfMonth(month), tag, closed);
    setClosedTags(getClosedTags(ymOfMonth(month)));
  };
  /** Ci sto scrivendo dentro (o ci cerco una riga): se è chiusa si riapre. */
  const reveal = (tag: string | null) => {
    if (tag && getClosedTags(ymOfMonth(month)).has(tag)) toggleClosed(tag, false);
  };

  /** Riga finita in un altro mese: lo dico, con "Annulla" per rimetterla com'era (se mi sono sbagliata). */
  const notifyIfMoved = useCallback((date: string, undo?: () => void) => {
    const m = monthOf(date);
    if (!sameMonth(m, month)) {
      showToast({
        message: `Salvata in ${monthName(m.m)}${m.y !== month.y ? ` ${m.y}` : ''}`,
        ...(undo
          ? {
              actionLabel: 'Annulla',
              onAction: () => {
                undo();
                setToast(null);
              },
            }
          : {}),
      });
    }
  }, [month, showToast]);
  /** Rimette una riga com'era prima di una modifica (testo, importo, data). */
  const undoEdit = (before: Line) => () => {
    updateLine(before.id, reparse(before, before.raw), before.status);
    setDate(before.id, before.date, before.status, before.raw, before.ownDate);
    reload();
    sync(before.id);
  };

  const goMonth = useCallback((delta: number) => {
    setEditingId(null);
    setSelection(null);
    openFixed.current = null;
    setMonth((m) => shiftMonth(m, delta));
  }, []);

  const openCalendar = () => {
    setEditingId(null);
    Keyboard.dismiss();
    setSummaries(monthSummaries());
    setCalPlanned(plannedForCalendar());
    setRules(listRecurring());
    setCalendarOpen(true);
    tourDid('calendar');
  };

  const openDetail = (kind: DetailKind) => {
    setEditingId(null);
    Keyboard.dismiss();
    setPrevLines(listMonth(shiftMonth(month, -1)));
    setDetail(kind);
  };

  /** ↻ accanto a una riga in modifica: pannellino con cosa e quanto, giorno e frequenza. */
  // line = riga esistente; null = sto scrivendo una riga nuova nel campo in fondo
  const [repeat, setRepeat] = useState<{ line: Line | null; rule: RecurringRule | null; target: RepeatTarget } | null>(null);

  const openRepeat = (line: Line, text: string) => {
    setEditingId(null);
    Keyboard.dismiss();
    const rule = line.recurringId !== null ? listRecurring().find((r) => r.id === line.recurringId) ?? null : null;
    // Testo senza parole di data: il giorno si sceglie nel mini calendario.
    const p = reparse(line, text.trim() || line.raw);
    const base = p.amountCents !== null && (p.kind === 'expense' || p.kind === 'income')
      ? instanceRaw({ ...p, kind: p.kind, amountCents: p.amountCents })
      : text.trim() || line.raw;
    setRepeat({
      line,
      rule,
      target: rule
        ? { title: 'Spesa fissa', text: instanceRaw(rule), day: rule.day, every: rule.every, unit: rule.unit ?? 'month', date: line.date, canStop: true }
        : { title: 'Rendi fissa', text: base, day: Number(line.date.slice(8, 10)), every: 1, unit: 'month' as Unit, date: line.date, canStop: false },
    });
  };

  const saveRepeat = (text: string, day: number, every: number, unit: Unit = 'month', date?: string) => {
    if (!repeat) return;
    const { line, rule } = repeat;
    const p = parseLine(text);
    if (p.kind === 'balance') return;
    setRepeat(null);
    let startYm: string;
    if (rule) {
      // già fissa: prima testo e importo (stesso giorno e frequenza)…
      const oldUnit = rule.unit ?? 'month';
      if (day === 0 || !date) {
        updateRecurring(rule.id, p, day, every, todayIso()).forEach((l) => cancelReminder(l));
      } else {
        updateRecurring(rule.id, p, rule.day, rule.every, todayIso()).forEach((l) => cancelReminder(l));
        // …poi, se ho cambiato giorno o frequenza, la nuova regola dal giorno scelto nel calendario
        if (unit !== oldUnit || every !== rule.every || day !== rule.day) {
          setRuleSchedule(rule.id, unit, every, date, todayIso()).forEach((l) => cancelReminder(l));
        }
      }
      startYm = rule.startYm;
    } else if (line) {
      // riga esistente: diventa fissa dal giorno scelto nel calendario
      cancelReminder(line);
      deleteLine(line.id);
      startYm = date && day ? ymOf(date) : ymOf(line.date);
      createRecurring({ ...p, recurring: true, every, unit, date: date && day ? date : instanceDate(startYm, day) }, day);
    } else {
      // riga nuova: parte dal mese che sto guardando; se in questo mese il giorno è già passato, dal prossimo
      const viewYm = `${month.y}-${String(month.m).padStart(2, '0')}`;
      startYm = instanceDate(viewYm, day) >= todayIso() || viewYm !== ymOf(todayIso()) ? viewYm : ymAdd(viewYm, 1);
      createRecurring({ ...p, recurring: true, every, date: instanceDate(startYm, day) }, day);
      setDraft('');
    }
    refreshFixed();
    reload();
    showToast({ message: `Fissa: ${p.description || 'spesa'}, ${ruleLabel(day, every, startYm)}` });
  };

  // ---- Ripeti: menu come su Calendario (Non si ripete / Ogni mese / … / Ogni anno). Il giorno si cambia toccando la data. ----
  /** Etichetta corta di una ripetizione: "Ogni 4 mesi", "Ogni 3 settimane". */
  const repeatName = (unit: Unit, every: number) =>
    REPEAT_OPTIONS.find((o) => o.unit === unit && o.every === every)?.label
    ?? (unit === 'day' ? (every === 1 ? 'Ogni giorno' : `Ogni ${every} giorni`) : unit === 'week' ? `Ogni ${every} settimane` : `Ogni ${every} mesi`);

  /** "Personalizza…": "Ogni [N] [settimane | mesi]" con le rotelle, senza scrivere. */
  const [customRepeat, setCustomRepeat] = useState<{ start: { unit: Unit; every: number }; done: (unit: Unit, every: number) => void } | null>(null);
  const askCustomRepeat = (done: (unit: Unit, every: number) => void, start: { unit: Unit; every: number } = { unit: 'month', every: 2 }) =>
    setCustomRepeat({ start, done });

  /** Da dove riparte una fissa cambiata dalla lista: la sua prossima riga, o oggi. */
  const nextDateOf = (r: RecurringRule) => nextDateOfRule(r.id, todayIso()) ?? todayIso();

  /** Cambio ogni quanto si ripete una fissa, partendo dalla data di quella riga. */
  const applySchedule = (rule: RecurringRule, unit: Unit, every: number, anchor: string) => {
    setRuleSchedule(rule.id, unit, every, anchor, todayIso()).forEach((l) => cancelReminder(l));
    refreshFixed();
    reload();
    showToast({ message: `${rule.description || 'spesa'}: ${repeatName(unit, every).toLowerCase()}` });
  };

  const buildRepeatMenu = (line: Line, text?: string) => {
    const rule = line.recurringId !== null ? listRecurring().find((r) => r.id === line.recurringId) ?? null : null;
    const items: MenuItem[] = [];
    if (rule) {
      items.push({
        label: 'Non si ripete',
        onPress: () => {
          removeRecurrence(rule.id, ymOf(line.date), todayIso()).forEach((l) => cancelReminder(l));
          setRules(listRecurring());
          reload();
          showToast({ message: 'Ora è una riga normale' });
        },
      });
      for (const o of REPEAT_OPTIONS) {
        const on = rule.unit === o.unit && rule.every === o.every;
        items.push({ label: o.label, checked: on, onPress: () => !on && applySchedule(rule, o.unit, o.every, line.date) });
      }
      items.push({
        label: isStandardRepeat(rule.unit, rule.every) ? 'Personalizza…' : `Personalizza… (${repeatName(rule.unit, rule.every).toLowerCase()})`,
        checked: !isStandardRepeat(rule.unit, rule.every),
        onPress: () => askCustomRepeat((u, n) => applySchedule(rule, u, n, line.date), { unit: rule.unit ?? 'month', every: rule.every }),
      });
      items.push({
        label: 'Ferma dai prossimi mesi',
        separatorBefore: true,
        onPress: () => {
          // resta fino al mese di questa riga, poi basta
          stopRecurring(rule.id, line.date).forEach((l) => cancelReminder(l));
          setRules(listRecurring());
          reload();
          showToast({ message: 'Spesa fissa fermata' });
        },
      });
      return { title: `Ogni quanto? · ora ${labelOf(rule).toLowerCase()}`, items };
    }
    // riga normale → diventa fissa a partire dalla sua data
    const makeFixed = (unit: Unit, every: number) => {
      const p0 = reparse(line, (text ?? line.raw).trim() || line.raw);
      if (p0.kind === 'balance') return;
      const day = Number(line.date.slice(8, 10));
      setEditingId(null);
      cancelReminder(line);
      deleteLine(line.id);
      createRecurring({ ...p0, recurring: true, every, unit, date: line.date }, day);
      refreshFixed();
      reload();
      showToast({ message: `Fissa: ${p0.description || 'spesa'}, ${ruleLabel(day, every, ymOf(line.date), unit, line.date)}` });
    };
    // Fissa già ferma: "Ferma" c'è lo stesso, con la spunta; scegliendo una frequenza riparte
    const stoppedId = line.recurringId;
    items.push({
      label: 'Non si ripete',
      checked: stoppedId === null,
      onPress: () => {
        if (stoppedId === null) return;
        removeRecurrence(stoppedId, ymOf(line.date), todayIso()).forEach((l) => cancelReminder(l));
        reload();
        showToast({ message: 'Ora è una riga normale' });
      },
    });
    for (const o of REPEAT_OPTIONS) items.push({ label: o.label, onPress: () => makeFixed(o.unit, o.every) });
    items.push({ label: 'Personalizza…', onPress: () => askCustomRepeat(makeFixed) });
    if (stoppedId !== null) items.push({ label: 'Ferma dai prossimi mesi', checked: true, separatorBefore: true, onPress: () => {} });
    return { title: `Ogni quanto? · dal ${Number(line.date.slice(8, 10))}`, items };
  };

  /** "Togli ricorrenza" dal pannello: la riga resta, normale; la fissa e i mesi futuri non pagati spariscono. */
  const unrepeat = () => {
    if (!repeat?.rule || !repeat.line) return;
    removeRecurrence(repeat.rule.id, ymOf(repeat.line.date), todayIso()).forEach((l) => cancelReminder(l));
    setRepeat(null);
    setRules(listRecurring());
    reload();
    showToast({ message: 'Ricorrenza tolta: ora è una riga normale' });
  };

  const stopRepeat = () => {
    if (!repeat?.rule) return;
    stopRecurring(repeat.rule.id, todayIso()).forEach((l) => cancelReminder(l));
    setRepeat(null);
    setRules(listRecurring());
    reload();
    showToast({ message: 'Spesa fissa fermata' });
  };

  /** Casella nell'elenco delle previste: la voce entra o esce da totali e previsione. */
  const toggleForecast = (l: Line) => {
    setInForecast(l.id, !l.inForecast);
    sync(l.id);
    reload();
    setPrevLines(listMonth(shiftMonth(month, -1)));
  };

  // Swipe orizzontale fuori dalle righe → cambio mese. Le righe si tengono solo lo swipe a sinistra.
  const goRef = useRef(goMonth);
  goRef.current = goMonth;
  const monthPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      if (g.dx > 60) goRef.current(-1);
      else if (g.dx < -60) goRef.current(1);
    },
  }), []);

  // ---------- Selezione di più righe ----------
  // null = non sto selezionando; altrimenti gli id selezionati (si entra tenendo premuta una riga o un titolo)
  const [selection, setSelection] = useState<ReadonlySet<number> | null>(null);
  const selectedLines = useMemo(() => (selection ? lines.filter((l) => selection.has(l.id)) : []), [selection, lines]);

  // ---- Selezione trascinando (quando sto già selezionando): pressione lunga su una riga e, senza staccare il dito, su o giù. ----
  const rowRefs = useRef(new Map<number, ComponentRef<typeof View>>());
  const listWrap = useRef<ComponentRef<typeof View>>(null);
  const scrollY = useRef(0);
  const listBox = useRef({ top: 0, bottom: 0 });
  const drag = useRef({
    active: false, anchor: 0, base: new Set<number>(), scrollAt: 0, key: '',
    pos: new Map<number, { y: number; h: number }>(),
  });
  const [scrollOn, setScrollOn] = useState(true);
  // La scritta "FISSE" sopra le fisse non serve: le fisse si riconoscono dal ↻ blu e stanno in alto.
  const fullData = useMemo((): ListItem<Line>[] => items.filter((it) => it.type !== 'fixedHeader'), [items]);
  // Quello che si vede: delle categorie chiuse solo il titolo
  const listData = useMemo(() => hideClosed(fullData, closedTags), [fullData, closedTags]);
  const lineOrder = useMemo(() => listData.flatMap((it) => (it.type === 'line' ? [it.line.id] : [])), [listData]);
  /** Da un punto di quello che si vede al punto giusto della nota intera: sotto una categoria chiusa = in fondo a lei. */
  const inFull = (after: number) => {
    if (after < 0) return after;
    const it = listData[after];
    let i = fullData.indexOf(it);
    if (it.type === 'header' && closedTags.has(it.tag)) {
      for (let n = fullData[i + 1]; n?.type === 'line' && n.line.recurringId === null && n.line.tag === it.tag; n = fullData[i + 1]) i++;
    }
    return i;
  };

  const startDrag = (id: number) => {
    setEditingId(null);
    Keyboard.dismiss();
    const base = new Set(selection ?? []);
    base.add(id);
    setSelection(new Set(base));
    const d = drag.current;
    d.active = true;
    d.anchor = id;
    d.base = base;
    d.scrollAt = scrollY.current;
    d.key = '';
    d.pos = new Map();
    setScrollOn(false);
    listWrap.current?.measureInWindow((_x, y, _w, h) => (listBox.current = { top: y, bottom: y + h }));
    for (const [lid, v] of rowRefs.current) v.measureInWindow((_x, y, _w, h) => d.pos.set(lid, { y, h }));
  };

  const moveDrag = (pageY: number) => {
    const d = drag.current;
    if (!d.active || d.pos.size === 0) return;
    // Vicino ai bordi la lista scorre da sola
    const box = listBox.current;
    if (pageY > box.bottom - 60) listRef.current?.scrollToOffset({ offset: scrollY.current + 14, animated: false });
    else if (pageY < box.top + 50 && scrollY.current > 0) listRef.current?.scrollToOffset({ offset: Math.max(0, scrollY.current - 14), animated: false });
    // Riga sotto il dito (o la più vicina)
    const shift = scrollY.current - d.scrollAt;
    let hit = d.anchor;
    let best = Infinity;
    for (const [id, { y, h }] of d.pos) {
      const top = y - shift;
      const dist = pageY < top ? top - pageY : pageY > top + h ? pageY - top - h : 0;
      if (dist < best) {
        best = dist;
        hit = id;
      }
    }
    const a = lineOrder.indexOf(d.anchor);
    const b = lineOrder.indexOf(hit);
    if (a < 0 || b < 0) return;
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (key === d.key) return;
    d.key = key;
    const next = new Set(d.base);
    lineOrder.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((id) => next.add(id));
    setSelection(next);
  };

  const endDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setScrollOn(true);
  };

  // ---- Trascinare una riga (o tutte quelle selezionate): pressione lunga, si solleva e la porto dove voglio, anche in un'altra categoria.
  // Tenendo premuto un titolo si sposta tutta la categoria. ----
  const keyOf = (it: ListItem<Line>) => (it.type === 'line' ? String(it.line.id) : it.type === 'header' ? `#${it.tag}` : '↻fisse');
  const headRefs = useRef(new Map<string, ComponentRef<typeof View>>());
  const [lifted, setLifted] = useState<{ line: Line | null; tag: string | null; ids: ReadonlySet<number> } | null>(null);
  const [dropAfter, setDropAfter] = useState<number | null>(null); // indice in listData; null = resta dov'è
  const ghostY = useRef(new Animated.Value(0)).current;
  const lift = useRef({
    active: false, moved: false, id: 0, tag: null as string | null, y: 0, h: 44, scrollAt: 0, after: null as number | null,
    pos: new Map<string, { y: number; h: number }>(), timer: undefined as ReturnType<typeof setInterval> | undefined,
  });
  useEffect(() => () => clearInterval(lift.current.timer), []);

  /** Sollevo una riga, o una categoria intera ("what" = nome della categoria). */
  const startLift = (what: Line | string, pageY: number) => {
    const line = typeof what === 'string' ? null : what;
    const tag = typeof what === 'string' ? what : null;
    // Se stavo scrivendo in un'altra riga, prima la salvo
    const open = editingLineNow();
    const text = activeInput.current?.getText?.();
    if (open && text !== undefined) endEdit(open, text);
    setEditingId(null);
    Keyboard.dismiss();
    const d = lift.current;
    Object.assign(d, { active: true, moved: false, id: line?.id ?? 0, tag, y: pageY, h: 44, after: null, pos: new Map() });
    setScrollOn(false);
    setLifted({ line, tag, ids: new Set(line ? movingWith(fullData, line.id, selection ?? NONE).map((l) => l.id) : groupIds(tag!)) });
    setDropAfter(null);
    requestAnimationFrame(() => {
      if (!d.active) return;
      d.scrollAt = scrollY.current;
      listWrap.current?.measureInWindow((_x, y, _w, h) => {
        listBox.current = { top: y, bottom: y + h };
        ghostY.setValue(d.y - y - d.h / 2);
      });
      for (const [id, v] of rowRefs.current) v.measureInWindow((_x, y, _w, h) => d.pos.set(String(id), { y, h }));
      for (const [tag, v] of headRefs.current) v.measureInWindow((_x, y, _w, h) => d.pos.set(`#${tag}`, { y, h }));
    });
    clearInterval(d.timer);
    // Col dito fermo vicino al bordo la nota continua a scorrere
    d.timer = setInterval(() => liftTo.current(d.y), 30);
  };

  const moveLift = (pageY: number) => {
    const d = lift.current;
    if (!d.active || d.pos.size === 0) return;
    d.moved ||= Math.abs(pageY - d.y) > 8;
    if (!d.moved) return; // tenuta premuta e basta
    d.y = pageY;
    const box = listBox.current;
    ghostY.setValue(pageY - box.top - d.h / 2);
    if (pageY > box.bottom - 60) listRef.current?.scrollToOffset({ offset: scrollY.current + 8, animated: false });
    else if (pageY < box.top + 40 && scrollY.current > 0) listRef.current?.scrollToOffset({ offset: Math.max(0, scrollY.current - 8), animated: false });
    const shift = scrollY.current - d.scrollAt;
    let after = -1;
    listData.forEach((it, i) => {
      const p = d.pos.get(keyOf(it));
      if (p && p.y - shift + p.h / 2 < pageY) after = i;
    });
    // Dito ancora sulla sua riga: non si sposta
    const own = d.pos.get(d.tag ? `#${d.tag}` : String(d.id));
    const still = own && pageY >= own.y - shift && pageY <= own.y - shift + own.h;
    const next = still ? null : d.tag ? clampGroup(listData, d.tag, after) : clampSlot(listData, d.id, after);
    if (next === d.after) return;
    d.after = next;
    setDropAfter(next);
  };
  const liftTo = useRef(moveLift);
  liftTo.current = moveLift;

  /** Categoria intera in un altro punto della nota. */
  const moveGroup = (tag: string, after: number) => {
    const blocks = dropGroup(fullData, tag, inFull(after));
    if (!blocks) return;
    const date = parseLine('', new Date(), month).date;
    const ids: number[] = [];
    blocks.forEach((b, i) => {
      ids.push(...b.ids);
      const next = blocks[i + 1];
      // Un titolo ancora senza voci tiene il posto con uno spazio sotto
      if (b.tag && !b.ids.length && (b.tag === tag || next)) ids.push(insertBlank(date, b.tag));
      // Voci libere subito sotto la categoria: le stacco con uno spazio, se no sembrano sue
      if (b.tag === tag && next && !next.tag && !next.blank) ids.push(insertBlank(date, null));
    });
    setPositions(ids);
    openTag.current = null;
    setSelection(null);
    reload();
  };

  const endLift = (drop: boolean) => {
    const d = lift.current;
    if (!d.active) return;
    d.active = false;
    clearInterval(d.timer);
    setScrollOn(true);
    setLifted(null);
    setDropAfter(null);
    if (!d.moved) {
      // Tenuta premuta e lasciata senza trascinare: la seleziono (dal titolo, tutta la categoria)
      if (drop) setSelection(new Set([...(selection ?? []), ...(d.tag ? groupIds(d.tag) : [d.id])]));
      return;
    }
    if (drop) tourDid('moved');
    if (d.tag) {
      if (drop && d.after !== null) moveGroup(d.tag, d.after);
      return;
    }
    const moving = movingWith(fullData, d.id, selection ?? NONE);
    const to = drop && d.after !== null ? dropLines(fullData, moving, inFull(d.after)) : null;
    if (!to) return;
    const ym = ymOfMonth(month);
    const today = todayIso();
    const placed = moving.map((line) => {
      const tag = line.recurringId !== null ? line.tag : to.tag; // le fisse cambiano solo posto
      const next = { id: line.id, raw: line.raw, tag, date: line.date, status: line.status };
      if (tag === line.tag) return next;
      next.raw = withoutTag(line.raw, line.tag);
      // Come quando cambio categoria scrivendo: se il giorno non l'ho scelto io, segue il titolo nuovo
      const old = tagTitleDate(ym, line.tag, today);
      if ((line.kind !== 'expense' && line.kind !== 'income') || !followsTitle(line, old)) return next;
      const date = tagTitleDate(ym, tag, today) ?? (old && line.date === old ? parseLine('', new Date(), month).date : line.date);
      return date === line.date ? next : { ...next, date, status: statusForNew({ ...reparse(line, line.raw), date }, today) };
    });
    const undo = moveLines(moving, placed, to.ids);
    const syncAll = () => moving.forEach((l) => sync(l.id));
    openTag.current = null;
    setSelection(null);
    reload();
    syncAll();
    // Avviso solo se qualche voce ha cambiato categoria
    const changed = placed.filter((p, i) => p.tag !== moving[i].tag && !isBlank(moving[i]));
    if (!changed.length) return;
    const many = changed.length > 1;
    const where = to.tag ? `${many ? `${changed.length} voci spostate` : 'Spostata'} in ${tagLabel(to.tag)}`
      : many ? `${changed.length} voci fuori dalla categoria` : 'Fuori dalla categoria';
    const dated = placed.find((p, i) => p.date !== moving[i].date && p.status === 'planned');
    showToast({
      message: dated ? `${where}, per il ${formatShortDate(dated.date)}` : where,
      actionLabel: 'Annulla',
      onAction: () => {
        undo();
        reload();
        syncAll();
        setToast(null);
      },
    });
  };

  // ---- Stile del testo (barra sopra la tastiera) ----
  // B / I / U / S agiscono sulla selezione, o su quello che scrivo da lì in poi, nel campo dove sto scrivendo.
  const activeInput = useRef<{ apply: (k: StyleKey) => void; getText?: () => string } | null>(null);
  const bottomRich = useRef<RichApi | null>(null);
  const bottomInput = { apply: (k: StyleKey) => bottomRich.current?.apply(k) };
  // Stili attivi al cursore: accendono B I U S nella barra.
  const [fmtOn, setFmtOn] = useState('');
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderCfg, setReminderCfg] = useState(() => getReminderConfig());
  const toggleFmt = (k: StyleKey) => activeInput.current?.apply(k);

  // ---- Pallino, avviso e ripeti dalla barra sopra la tastiera (riga in modifica, o riga nuova in fondo) ----
  const [pendingCheck, setPendingCheck] = useState(false); // righe nuove con il pallino, come le liste di Note
  const [pendingAlerts, setPendingAlerts] = useState<LineAlerts | null>(null); // avviso per la prossima riga nuova
  const editingLineNow = () => (editingId !== null ? lines.find((l) => l.id === editingId) ?? null : null);
  const toolCheck = () => {
    const l = editingLineNow();
    if (l) {
      setCheckbox(l.id, l.checkbox == null ? 0 : null);
      reload();
    } else setPendingCheck((v) => !v);
  };
  // Campanella nella riga in modifica: salvo il testo, poi avviso; senza data futura prima il giorno.
  // Mini calendario aperto: per l'avviso (bell) o per il ↻ (repeat); id null = riga nuova in fondo.
  const [dayPick, setDayPick] = useState<{ mode: 'bell' | 'repeat' | 'saldo' | 'date' | 'tag'; id: number | null; y: number; start?: string; tag?: string } | null>(null);
  const bellFromRow = (line: Line, text: string, y: number) => {
    endEdit(line, text);
    const l = getLine(line.id);
    if (!l) return; // diventata fissa: l'avviso si mette dalla campanella sulla riga
    if (l.status === 'planned') setRowMenu({ y, ...buildAlertMenu(l) });
    else setDayPick({ mode: 'bell', id: l.id, y });
  };
  /** Data nella riga in modifica: salvo il testo, poi il calendario. */
  const dateFromRow = (line: Line, text: string) => {
    endEdit(line, text);
    Keyboard.dismiss();
    const l = getLine(line.id);
    if (l) setDayPick({ mode: 'date', id: l.id, y: 0, start: l.date });
  };
  /** ↻ (nella riga o nella barra): prima il giorno nel calendario, poi "Ogni quanto?". */
  // ↻: subito "Ogni quanto?" (il giorno è quello della riga: si cambia toccando la data)
  const startRepeat = (line: Line | null, text: string, y: number) => {
    if (!line) {
      toolRepeat(y, true);
      return;
    }
    endEdit(line, text);
    const l = getLine(line.id);
    if (!l) return; // il testo diceva già "ogni mese": è diventata fissa da sola
    setRowMenu({ y, ...buildRepeatMenu(l) });
  };
  const pickDay = (iso: string) => {
    const pick = dayPick;
    setDayPick(null);
    if (!pick) return;
    if (pick.mode === 'tag') {
      if (pick.tag) saveTitle({ tag: pick.tag, date: iso });
      return;
    }
    const dateText = `${formatShortDate(iso)}/${iso.slice(0, 4)}`;
    // Dopo la chiusura del calendario apro il menu (avviso o frequenza).
    const later = (f: () => void) => setTimeout(f, 400);
    if (pick.mode === 'repeat' && pick.id === null) {
      // riga nuova: aggiungo la data al testo, poi le parole della frequenza
      setDraft((d) => `${d.replace(/\s+$/, '')} ${dateText}`.trim());
      later(() => toolRepeat(pick.y, true));
      return;
    }
    const l = pick.id !== null ? getLine(pick.id) : null;
    if (!l) return;
    if (pick.mode === 'saldo') {
      // il saldo è di quel giorno: da lì in poi l'app toglie le spese e aggiunge le entrate
      setDate(l.id, iso, 'done', `saldo ${formatNumber(l.amountCents ?? 0)}`);
      reload();
      later(() => setAccountOpen(true));
      return;
    }
    if (pick.mode === 'date') {
      // tocco sulla data: una fissa riparte da lì, e i mesi dopo la seguono
      changeDate(l, dateText);
      return;
    }
    if (pick.mode === 'bell') {
      changeDate(l, dateText);
      const after = getLine(l.id);
      if (after?.status === 'planned') later(() => setRowMenu({ y: pick.y, ...buildAlertMenu(after) }));
      return;
    }
    const rule = l.recurringId !== null ? listRecurring().find((r) => r.id === l.recurringId) ?? null : null;
    if (rule) {
      // già fissa: cambio il giorno della regola (questo mese e i successivi non ancora pagati)
      const day = Number(iso.slice(8, 10));
      if (day !== rule.day) {
        updateRecurring(rule.id, parseLine(instanceRaw(rule)), day, rule.every, todayIso()).forEach((x) => cancelReminder(x));
        refreshFixed();
        reload();
      }
    } else {
      changeDate(l, dateText);
    }
    const after = getLine(l.id) ?? l;
    later(() => setRowMenu({ y: pick.y, ...buildRepeatMenu(after) }));
  };

  const toolBell = (y: number) => {
    const l = editingLineNow();
    if (l) {
      if (l.status === 'planned') setRowMenu({ y, ...buildAlertMenu(l) });
      else showToast({ message: "L'avviso serve per le spese con una data futura (es. \"il 28\")" });
      return;
    }
    const cur = pendingAlerts?.alerts ?? null;
    setRowMenu({
      y,
      title: 'Avviso per la riga che stai scrivendo',
      items: [
        { label: 'Automatico', checked: cur === null, onPress: () => setPendingAlerts(null) },
        { label: 'Nessuno', checked: cur?.length === 0, onPress: () => setPendingAlerts({ time: null, alerts: [] }) },
        ...ALERT_OPTIONS.map((m) => ({
          label: alertLabel(m),
          checked: cur?.length === 1 && cur[0] === m,
          onPress: () => setPendingAlerts({ time: null, alerts: [m], v: 2 }),
        })),
      ],
    });
  };
  /** dayChosen = il giorno è già stato scelto nel calendario (riga nuova): ora solo la frequenza. */
  const toolRepeat = (y: number, dayChosen = false) => {
    const l = editingLineNow();
    if (l) {
      startRepeat(l, activeInput.current?.getText?.() ?? l.raw, y);
      return;
    }
    if (!dayChosen) {
      startRepeat(null, draft, y);
      return;
    }
    // riga nuova: aggiungo le parole al testo ("ogni mese"…), il resto lo capisce l'app
    setRowMenu({
      y,
      title: 'Ogni quanto?',
      items: [
        ...REPEAT_OPTIONS.map((o) => ({
          label: o.label,
          onPress: () => setDraft((d) => `${d.replace(/\s+$/, '')} ${o.words}`.trim()),
        })),
        {
          label: 'Personalizza…',
          onPress: () => askCustomRepeat((u, n) => {
            // il parser capisce "ogni N mesi" fino a 12 e "ogni 2 settimane": oltre, lo imposto dopo dal menu della riga
            const w = u === 'day' ? null : u === 'week' ? (n === 1 ? 'ogni settimana' : n === 2 ? 'ogni 2 settimane' : null) : n === 1 ? 'ogni mese' : n <= 12 ? `ogni ${n} mesi` : null;
            if (!w) return showToast({ message: 'Salva la riga, poi tocca ↻ per sceglierlo' });
            setDraft((d) => `${d.replace(/\s+$/, '')} ${w}`.trim());
          }),
        },
      ],
    });
  };

  // ---- Avviso di una spesa: menu dell'iPhone, come su Calendario ----
  const saveAlerts = (l: Line, la: LineAlerts | null, msg: string) => {
    const json = la && (la.time || la.alerts !== null) ? JSON.stringify({ ...la, v: 2 }) : null;
    if (l.recurringId !== null) {
      setRuleReminder(l.recurringId, json);
      plannedOfRule(l.recurringId, todayIso()).forEach((id) => sync(id));
    } else {
      setLineReminder(l.id, json);
      sync(l.id);
    }
    reload();
    showToast({ message: msg });
  };

  const askTime = (l: Line, cur: LineAlerts | null) => {
    const apply = (txt?: string) => {
      const m = /^(\d{1,2})(?:[:.,](\d{2}))?$/.exec((txt ?? '').trim());
      if (!txt?.trim()) return saveAlerts(l, { time: null, alerts: null }, 'Tutto il giorno');
      if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return showToast({ message: 'Ora non valida: scrivi ad esempio 15:30' });
      const time = `${m[1].padStart(2, '0')}:${(m[2] ?? '00').padStart(2, '0')}`;
      saveAlerts(l, { time, alerts: null }, `Ora ${time}`);
    };
    if (Platform.OS === 'ios') {
      Alert.prompt('Ora della spesa', 'Es. 15:30. Lascia vuoto per "tutto il giorno".', [
        { text: 'Annulla', style: 'cancel' },
        { text: 'Salva', onPress: apply },
      ], 'plain-text', cur?.time ?? '', 'numbers-and-punctuation');
    } else apply(cur?.time ?? '');
  };

  const [rowMenu, setRowMenu] = useState<{ y: number; title: string; items: MenuItem[] } | null>(null);
  const alertsOf = (l: Line) =>
    parseLineAlerts(l.recurringId !== null ? getRuleReminder(l.recurringId) : l.reminder, reminderCfg.hour);
  // ---- "Personalizza…" della campanella: giorno e ora scelti con calendario e rotella ----
  const [customAlert, setCustomAlert] = useState<{ line: Line; time: string | null; start: { date: string; time: string } } | null>(null);
  const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  /** Momento dell'avviso: inizio della spesa meno i minuti scelti. */
  const alertMoment = (date: string, time: string | null, minutes: number) =>
    new Date(startOf(date, time, reminderCfg.hour).getTime() - minutes * 60000);
  const customAlertText = (date: string, time: string | null, minutes: number) => {
    const at = alertMoment(date, time, minutes);
    return `${formatShortDate(isoOf(at))} alle ${hm(at)}`;
  };
  const saveCustomAlert = (date: string, t: string) => {
    if (!customAlert) return;
    const { line, time } = customAlert;
    setCustomAlert(null);
    const [y, mo, d] = date.split('-').map(Number);
    const [h, mi] = t.split(':').map(Number);
    const at = new Date(y, mo - 1, d, h, mi, 0);
    const minutes = Math.round((startOf(line.date, time, reminderCfg.hour).getTime() - at.getTime()) / 60000);
    saveAlerts(line, { time, alerts: [minutes], v: 2 }, `Avviso: ${formatShortDate(date)} alle ${t}`);
  };
  /** Testo dell'avviso di una spesa nella pagina Notifiche. */
  const alertLabelFor = (l: Line) => {
    const cur = alertsOf(l);
    const time = cur?.time ?? null;
    const chosen = cur?.alerts ?? null;
    const t = time ? ` · ${time}` : '';
    if (chosen === null) return { text: `Automatico${t}`, custom: false };
    if (chosen.length === 0) return { text: `Nessuno${t}`, custom: true };
    if (!ALERT_OPTIONS.includes(chosen[0])) return { text: customAlertText(l.date, time, chosen[0]), custom: true };
    return { text: `${alertLabel(chosen[0])}${t}`, custom: true };
  };
  /** Menu dell'avviso di una spesa (come in Calendario), aperto dalla pagina Notifiche. */
  const buildAlertMenu = (l: Line) => {
    const cur = parseLineAlerts(l.recurringId !== null ? getRuleReminder(l.recurringId) : l.reminder);
    const time = cur?.time ?? null;
    const chosen = cur?.alerts ?? null;
    const auto = defaultAlerts(reminderCfg);
    // Senza scelta (null) vale l'avviso generale: lo mostro spuntato fra le scelte fisse.
    const eff = chosen ?? auto;
    const custom = eff.length === 1 && !ALERT_OPTIONS.includes(eff[0]) ? eff[0] : null;
    const items: MenuItem[] = [
      { label: 'Nessuno', checked: eff.length === 0, onPress: () => saveAlerts(l, { time, alerts: [] }, 'Nessun avviso') },
      ...ALERT_OPTIONS.map((m) => ({
        label: alertLabel(m),
        checked: eff.length === 1 && eff[0] === m,
        onPress: () => saveAlerts(l, { time, alerts: [m], v: 2 }, `Avviso: ${alertLabel(m)}`),
      })),
      {
        label: custom !== null ? `Personalizza… (${customAlertText(l.date, time, custom)})` : 'Personalizza…',
        checked: custom !== null,
        separatorBefore: true,
        onPress: () => {
          const at = alertMoment(l.date, time, custom ?? eff[0] ?? 0);
          setCustomAlert({ line: l, time, start: { date: isoOf(at), time: hm(at) } });
        },
      },
    ];
    return { title: l.recurringId !== null ? 'Avviso · fissa: vale per tutti i mesi' : 'Avviso', items };
  };


  const toggleSelect = (id: number) =>
    setSelection((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size ? next : null; // tolta l'ultima, ho finito di selezionare
    });

  /** Righe che si vedono sotto il titolo (le fisse stanno in alto, non contano). */
  const groupIds = (tag: string) => lines.filter((l) => l.tag === tag && l.recurringId === null).map((l) => l.id);
  /** Mentre seleziono, tocco sul titolo: prende tutta la categoria, o la lascia se era già tutta scelta. */
  const toggleGroup = (tag: string) =>
    setSelection((prev) => {
      const ids = groupIds(tag);
      const next = new Set(prev ?? []);
      const all = ids.every((id) => next.has(id));
      ids.forEach((id) => (all ? next.delete(id) : next.add(id)));
      return next.size ? next : null;
    });

  /** Elimina tutte le selezionate (le fisse solo da questo mese). Annulla rimette tutto. */
  const deleteSelected = () => {
    const chosen = selectedLines;
    if (!chosen.length) return;
    for (const l of chosen) {
      cancelReminder(l);
      trashLine(l.id);
    }
    setSelection(null);
    reload();
    showToast({
      message: chosen.length === 1 ? '1 riga eliminata' : `${chosen.length} righe eliminate`,
      actionLabel: 'Annulla',
      onAction: () => {
        chosen.forEach((l) => {
          restoreLine(l);
          sync(l.id);
        });
        reload();
        setToast(null);
      },
    });
  };

  /** Togli dai conti (o rimetti, se erano già tutte tolte). */
  const toggleSelectedForecast = () => {
    const chosen = selectedLines.filter((l) => l.amountCents !== null);
    if (!chosen.length) return;
    const allOff = chosen.every((l) => !l.inForecast);
    chosen.forEach((l) => {
      setInForecast(l.id, allOff);
      sync(l.id);
    });
    setSelection(null);
    reload();
    showToast({ message: allOff ? 'Di nuovo contate' : 'Non contate: restano nella nota ma fuori dai totali' });
  };

  /** Rimette la nota com'era in quel momento. */
  const putBack = (state: string) => {
    const { gone, ids } = restoreSnapshot(state);
    gone.forEach((l) => cancelReminder(l));
    openTag.current = null;
    setEditingId(null);
    setSelection(null);
    setToast(null);
    setTagColors(getTagColors());
    setHasAccount(hasBalance());
    setPrevLines(listMonth(shiftMonth(month, -1)));
    refreshFixed();
    reload();
    ids.forEach((id) => sync(id));
  };
  /** Frecce in alto: un passo indietro o avanti, nel mese in cui avevo fatto la modifica. */
  const stepBy = (dir: 'past' | 'future') => {
    // Riga aperta: prima la salvo, così è lei l'ultima modifica
    const open = editingLineNow();
    const text = activeInput.current?.getText?.();
    if (open && text !== undefined) endEdit(open, text);
    flushStep();
    const h = history.current;
    const step = h[dir].pop();
    if (!step || h.now === null) return;
    h[dir === 'past' ? 'future' : 'past'].push({ state: h.now, month: step.month });
    markStep(true);
    putBack(step.state);
    if (!sameMonth(step.month, month)) setMonth(step.month);
    if (dir === 'past') tourDid('undone');
  };

  /** Swipe sul titolo: via la categoria da questo mese, con tutte le sue voci (le fisse restano). */
  const removeGroup = (tag: string) => {
    const before = snapshot();
    const gone = lines.filter((l) => l.tag === tag && l.recurringId === null);
    gone.forEach((l) => {
      cancelReminder(l);
      trashLine(l.id);
    });
    deleteTagTitle(ymOfMonth(month), tag);
    setTagClosed(ymOfMonth(month), tag, false);
    if (openTag.current?.tag === tag) openTag.current = null;
    reload();
    const n = gone.filter((l) => !isBlank(l)).length;
    showToast({
      message: `${tagLabel(tag)} eliminata${n ? ` con ${n === 1 ? '1 voce' : `${n} voci`}` : ''}`,
      actionLabel: 'Annulla',
      onAction: () => putBack(before),
    });
  };

  /** "Riordina" (per data): tutto il mese, ogni categoria per conto suo. */
  const sortByDate = () => {
    const before = snapshot();
    setPositions(byDate(fullData));
    setSelection(null);
    reload();
    showToast({ message: 'In ordine di data', actionLabel: 'Annulla', onAction: () => putBack(before) });
  };

  /** Copia il testo delle righe selezionate, una per riga (si può incollare in Note o di nuovo qui). */
  const copySelected = async () => {
    const text = selectedLines.map((l) => stripMarks(l.raw)).join('\n');
    if (!text) return;
    await Clipboard.setStringAsync(text);
    setSelection(null);
    showToast({ message: selectedLines.length === 1 ? 'Riga copiata' : `${selectedLines.length} righe copiate` });
  };

  /** Voce nuova senza data in una categoria prevista: prende la data del titolo. */
  const withTitleDate = (p: ParsedLine): ParsedLine => {
    if (p.hasExplicitDate || p.recurring || (p.kind !== 'expense' && p.kind !== 'income')) return p;
    const date = tagTitleDate(ymOfMonth(month), p.tag, todayIso());
    return date ? { ...p, date } : p;
  };

  /** Titolo appena scritto ("#regali"): finché non salto una riga, le voci nuove vanno lì. */
  const openTag = useRef<{ ym: string; tag: string } | null>(null);
  /** Ho scritto "Fisse": finché non salto una riga (o cambio mese), le voci nuove si ripetono ogni mese. */
  const openFixed = useRef<string | null>(null);
  const startFixedList = () => {
    openTag.current = null;
    openFixed.current = ymOfMonth(month);
    return 'Scrivi le fisse: si ripetono ogni mese';
  };
  /** "ogni mese" senza dire cosa: non salvo una fissa senza nome, che non si vedrebbe. */
  const namelessFixed = (p: ParsedLine) => p.recurring && p.amountCents === null && !p.description.trim();
  const NAMELESS = 'Scrivi anche cosa: es. luce 40 ogni mese';
  const shownNow = () => groupLines(listMonth(month), NONE, {}, getTagTitles(ymOfMonth(month)));
  const linesOf = (its: ListItem<Line>[]) => its.flatMap((it) => (it.type === 'line' ? [it.line] : []));
  /** Categoria sopra il punto in cui sto scrivendo. */
  const tagAbove = () => (openTag.current?.ym === ymOfMonth(month) ? openTag.current.tag : bottomTag(shownNow()));

  /** Titolo toccato e cambiato: nome (in tutti i mesi), data scritta accanto, colore. */
  const editTitle = (tag: string, text: string, color: string, oldColor: string) => {
    if (color !== oldColor) {
      setTagColor(tag, color);
      setTagColors(getTagColors());
    }
    const t = parseTitleEdit(text, new Date(), month);
    if (!t) return showToast({ message: 'Nome non valido: es. Regali · Regali 28/12' });
    const today = todayIso();
    const old = tagTitleDate(ymOfMonth(month), tag, today);
    const renamed = t.tag !== tag;
    const undoName = renamed ? renameTag(tag, t.tag, color) : null;
    // data lasciata com'era ("10/01" può essere di un altro anno)
    if (old && t.date && text.trim().endsWith(formatShortDate(old))) t.date = old;
    const newDate = t.date !== old ? t.date ?? today : null; // data cancellata dal titolo = tolta
    const done = newDate ? applyTitle({ tag: t.tag, date: newDate }) : null;
    openTag.current = null;
    const refresh = () => {
      setTagColors(getTagColors());
      setRules(listRecurring());
      reload();
    };
    refresh();
    if (!renamed && !done) return;
    showToast({
      message: done && !renamed ? done.message : `Ora si chiama ${tagLabel(t.tag)}`,
      actionLabel: 'Annulla',
      onAction: () => {
        done?.onAction?.();
        undoName?.();
        refresh();
        setToast(null);
      },
    });
  };

  /** Ultima fissa creata in automatico: l'avviso offre "Non fissa" per tornare a una riga normale. */
  const lastAutoFixed = useRef<{ ruleId: number; ym: string } | null>(null);

  /** "#regali" o "#regali il 28": titolo della categoria, con la data per tutte le voci sotto. Restituisce l'avviso. */
  const applyTitle = (t: TagTitle): ToastState => {
    const today = todayIso();
    openFixed.current = null;
    reveal(t.tag);
    tourDid('title');
    const had = getTagTitles(ymOfMonth(month)).get(t.tag) ?? null;
    const { changed, undo } = applyTagTitle(ymOfMonth(month), t, today);
    // Titolo che c'era già più su: quello che scrivo adesso va comunque lì sotto
    openTag.current = !t.date || sameMonth(monthOf(t.date), month) ? { ym: ymOfMonth(month), tag: t.tag } : null;
    changed.forEach((l) => sync(l.id));
    const name = tagLabel(t.tag);
    const m = t.date ? monthOf(t.date) : month;
    const where = sameMonth(m, month) ? '' : `, in ${monthName(m.m)}${m.y !== month.y ? ` ${m.y}` : ''}`;
    const message = !t.date ? `Categoria ${name}`
      : t.date > today ? `${name}: tutto previsto per il ${formatShortDate(t.date)}${where}`
      : t.date < today ? `${name}: voci spostate al ${formatShortDate(t.date)}${where}`
      : had ? `${name}: data tolta` : `Categoria ${name}`;
    return {
      message,
      actionLabel: 'Annulla',
      onAction: () => {
        undo();
        changed.forEach((l) => sync(l.id));
        reload();
        setToast(null);
      },
    };
  };
  /** "from" = la riga che è diventata il titolo: con Annulla torna. */
  const saveTitle = (t: TagTitle, from?: Line) => {
    const done = applyTitle(t);
    reload();
    showToast({
      ...done,
      onAction: () => {
        if (from) restoreLine(from);
        done.onAction?.();
        if (from) sync(from.id);
      },
    });
  };

  /** Salva una riga di testo. Restituisce cosa mostrare nell'avviso (se serve). */
  const addOne = (text: string): string | null => {
    lastAutoFixed.current = null;
    if (isFixedTitle(text)) return startFixedList();
    const title = parseTagTitle(text, new Date(), month);
    if (title) return applyTitle(title).message;
    let p = parseLine(text, new Date(), month);
    if (namelessFixed(p)) return NAMELESS;
    // Sotto "Fisse": si ripete ogni mese anche senza scriverlo
    if (openFixed.current === ymOfMonth(month) && !p.recurring && p.kind !== 'balance') p = { ...p, recurring: true, every: 1, unit: 'month' };
    if (p.recurring && (p.kind === 'expense' || p.kind === 'income' || p.kind === 'note')) {
      // Spesa fissa (o promemoria fisso senza cifra): salvo la regola, le righe dei mesi le genera refreshFixed.
      // Ogni mese: parte dal mese scritto ("5 ottobre") o, se c'è solo il giorno, da quello che sto guardando.
      // Le altre frequenze (es. "il 15/1 ogni anno") partono dalla data scritta.
      const day = p.noDate ? NO_DAY : Number(p.date.slice(8, 10));
      const rp = { ...p, date: fixedStartDate(text, p, new Date(), month) };
      const rulesBefore = listRecurring().length;
      const ruleId = createRecurring(rp, day);
      const createdOver = listRecurring().length <= rulesBefore; // unita a una uguale
      tourDid('fixed');
      if (p.time) setRuleReminder(ruleId, JSON.stringify({ time: p.time, alerts: null, v: 2 }));
      if (createdOver) return `${p.description}: c'era già, ora è una sola`;
      lastAutoFixed.current = { ruleId, ym: ymOf(rp.date) };
      const what = p.kind === 'note' ? 'Promemoria fisso' : 'Fissa';
      return `${what}: ${p.description || 'spesa'}, ${ruleLabel(day, p.every, ymOf(rp.date), p.unit, rp.date)}`;
    }
    // Scritta sotto una categoria: ci entra da sola, senza "#"
    if (p.tag) openTag.current = null;
    else if (p.kind !== 'balance') p = { ...p, tag: tagAbove() };
    p = withTitleDate(p);
    const id = insertLine(p, statusForNew(p, todayIso()));
    if (p.kind === 'balance') tourDid('account');
    else tourDid('line', ...(p.tag ? ['tagged' as const] : []), ...(statusForNew(p, todayIso()) === 'planned' ? ['planned' as const] : []));
    if (sameMonth(monthOf(p.date), month)) reveal(p.tag);
    if (!p.tag && p.kind !== 'balance') {
      // Riga libera sotto spazi o categorie: tiene il posto in cui l'ho scritta
      const now = linesOf(shownNow());
      if (now.some((l) => l.id === id) && now.some((l) => l.recurringId === null && (l.tag || isBlank(l) || l.pos != null))) setPositions(now.map((l) => l.id));
    }
    if (p.time || pendingAlerts) {
      // "alle 15" scritto e/o avviso scelto dalla barra
      setLineReminder(id, JSON.stringify({ time: p.time ?? null, alerts: pendingAlerts?.alerts ?? null, v: 2 }));
      setPendingAlerts(null);
    }
    if (pendingCheck) setCheckbox(id, 0);
    sync(id);
    if (p.kind === 'balance') {
      setHasAccount(true);
      return `Saldo conto: ${formatEuro(p.amountCents!)}`;
    }
    const m = monthOf(p.date);
    return sameMonth(m, month) ? null : `Salvata in ${monthName(m.m)}${m.y !== month.y ? ` ${m.y}` : ''}`;
  };

  /**
   * "Aggiungi spesa" da Speso, Previste o Fisse: la riga finisce nella nota come le altre.
   * Da Previste nasce prevista, da Fisse si ripete ogni mese (se non scrivo altro). La data scritta vince sempre:
   * se la voce va da un'altra parte, "message" dice dove.
   */
  const addFromDetail = (kind: AddKind, text: string): AddResult => {
    const now = new Date();
    const p0 = parseLine(text, now, month);
    if (p0.amountCents === null || (p0.kind !== 'expense' && p0.kind !== 'income')) {
      return { ok: false, message: 'Scrivi anche la cifra: es. pizza 12,50' };
    }
    let p = kind === 'fixed' && !p0.recurring ? { ...p0, recurring: true, every: 1, unit: 'month' as Unit } : p0;
    if (kind === 'spent') {
      const spentOn = spentDate(text, p, now, month);
      // testo senza "il 10": la data è salvata a parte, così una modifica successiva non la sposta al mese dopo
      if (spentOn !== p.date) p = { ...p, date: spentOn, raw: instanceRaw({ ...p, kind: p0.kind, amountCents: p0.amountCents }) };
    }
    if (kind === 'planned') p = withTitleDate(p);
    const before = new Set(listMonth(month).map((l) => l.id));
    let date = p.date;
    if (p.recurring) {
      date = fixedStartDate(text, p, now, month);
      const ruleId = createRecurring({ ...p, date }, p.noDate ? NO_DAY : Number(p.date.slice(8, 10)));
      if (p.time) setRuleReminder(ruleId, JSON.stringify({ time: p.time, alerts: null, v: 2 }));
    } else {
      const id = insertLine(p, kind === 'planned' ? 'planned' : statusForNew(p, todayIso()));
      if (p.time) setLineReminder(id, JSON.stringify({ time: p.time, alerts: null, v: 2 }));
      sync(id);
    }
    refreshFixed();
    reload();
    setPrevLines(listMonth(shiftMonth(month, -1)));
    const added = listMonth(month).filter((l) => !before.has(l.id));
    if (added.some((l) => matchesDetail(l, kind))) return { ok: true, message: null };
    if (!added.length) {
      const m = monthOf(date);
      return { ok: true, message: `Salvata in ${monthName(m.m)}${m.y !== month.y ? ` ${m.y}` : ''}` };
    }
    const l = added[0];
    const where = l.kind === 'income' ? 'tra le entrate' : l.recurringId !== null ? 'nelle Fisse' : l.status === 'planned' ? 'nelle Previste' : 'in Speso';
    return { ok: true, message: `Salvata ${where}` };
  };

  const afterAdd = () => {
    setDraft('');
    refreshFixed();
    reload();
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  /** Invio senza testo: resta una riga vuota in fondo, come in Note, e la categoria sopra è finita. Da lì il mese tiene l'ordine che si vede. */
  const addBlank = () => {
    openFixed.current = null;
    openTag.current = null;
    const its = shownNow();
    // Subito sotto un titolo ancora senza voci è solo uno spazio: la categoria non è finita
    const tag = bottomTag(its);
    const bare = its.some((it) => it.type === 'header' && it.tag === tag && it.empty);
    const id = insertBlank(parseLine('', new Date(), month).date, bare ? tag : null);
    setPositions([...linesOf(its).map((l) => l.id), id]);
    setDraft('');
    reload();
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  const submit = () => {
    const text = draft.trim();
    if (!text) return addBlank();
    const title = isFixedTitle(text) ? null : parseTagTitle(text, new Date(), month);
    if (title) {
      const done = applyTitle(title);
      afterAdd();
      return showToast(done);
    }
    // "ogni 15 del mese regali" senza cifra: non la salvo come nota muta, chiedo l'importo e lascio il testo.
    const check = parseLine(text, new Date(), month);
    if (namelessFixed(check) && !isFixedTitle(text)) return showToast({ message: NAMELESS });
    const msg = addOne(text);
    const auto = lastAutoFixed.current;
    afterAdd();
    if (msg && auto) {
      // L'ho resa fissa da sola: se volevo solo scriverla, "Non fissa" la riporta a riga normale.
      showToast({
        message: msg,
        actionLabel: 'Non fissa',
        onAction: () => {
          removeRecurrence(auto.ruleId, auto.ym, todayIso()).forEach((l) => cancelReminder(l));
          setRules(listRecurring());
          reload();
          showToast({ message: 'Ora è una riga normale' });
        },
      });
    } else if (msg) showToast({ message: msg });
  };

  /** "Fine" sopra la tastiera: chiude e salva quello che ho scritto, anche nella riga nuova (senza testo chiude e basta). */
  const finish = () => {
    Keyboard.dismiss();
    // Le righe già scritte hanno getText e si salvano da sole quando la tastiera si chiude
    if (activeInput.current && !activeInput.current.getText && draft.trim()) submit();
  };

  /** Testo incollato con più righe: ogni riga diventa una voce, come in una nota. */
  const onDraftChange = (v: string) => {
    if (!hasLineBreak(v)) {
      setDraft(v);
      return;
    }
    const lines = splitPasted(v);
    if (lines.length === 0) {
      setDraft('');
      return;
    }
    // Una riga vuota nel testo incollato chiude l'elenco delle fisse
    for (const part of v.split(/(?:(?:\r\n|[\r\n\u2028\u2029\u0085\v\f])[ \t]*){2,}/)) {
      splitPasted(part).forEach((l) => addOne(l));
      openFixed.current = null;
    }
    afterAdd();
    showToast({ message: lines.length === 1 ? 'Aggiunta 1 riga' : `Aggiunte ${lines.length} righe` });
  };

  const remove = (line: Line) => {
    cancelReminder(line);
    trashLine(line.id);
    tourDid('removed');
    // Una fissa sparisce solo da questo mese: gli altri restano. Per fermarla del tutto: ↻ → Ferma.
    reload();
    showToast({
      message: line.recurringId !== null ? `Fissa eliminata solo a ${monthName(monthOf(line.date).m)}` : 'Riga eliminata',
      actionLabel: 'Annulla',
      onAction: () => {
        restoreLine(line);
        reload();
        sync(line.id);
        setToast(null);
      },
    });
  };

  const endEdit = (row: Line, text: string) => {
    setEditingId(null);
    const t = text.trim();
    if (t === row.raw) return;
    if (!t) return remove(row);
    if (row.recurringId === null && isFixedTitle(t)) {
      cancelReminder(row);
      deleteLine(row.id);
      reload();
      showToast({ message: startFixedList() });
      return inputRef.current?.focus();
    }
    if (row.recurringId === null && namelessFixed(parseLine(t, new Date(), month))) return showToast({ message: NAMELESS });
    const title = row.recurringId === null ? parseTagTitle(t, new Date(), month) : null;
    if (title) {
      // la riga è diventata il titolo di una categoria
      cancelReminder(row);
      deleteLine(row.id);
      return saveTitle(title, row);
    }
    let line = row;
    if (isBlank(row)) {
      // Scritto in una riga vuota: è una voce nuova, con la data di adesso, al posto dello spazio
      line = { ...row, createdAt: new Date().toISOString(), date: parseLine('', new Date(), month).date };
      setCreatedAt(line.id, line.createdAt);
    }
    let p = reparse(line, t);
    // Ho cambiato categoria: se la data non l'ho scelta io, segue il titolo nuovo (o torna a oggi se veniva da quello vecchio)
    let moved = false;
    if ((p.tag !== line.tag || isBlank(row)) && line.recurringId === null && !p.hasExplicitDate) {
      const old = tagTitleDate(ymOf(line.date), line.tag, todayIso());
      if (isBlank(row) || followsTitle(line, old)) {
        const plain = { ...p, date: old && line.date === old ? parseLine('', new Date(), month).date : p.date };
        const next = withTitleDate(plain);
        moved = next.date !== p.date;
        p = next;
      }
    }
    // Ho aggiunto "ogni mese" (o simili) a una riga normale: diventa una spesa fissa ↻ a partire dal suo giorno.
    if (p.recurring && line.recurringId === null && (p.kind === 'expense' || p.kind === 'income' || p.kind === 'note')) {
      cancelReminder(line);
      deleteLine(line.id);
      // Come quando la scrivo in fondo: ogni mese parte dal mese della riga, anche se il giorno è già passato,
      // così la fissa compare subito qui (prima saltava al mese dopo e spariva).
      const day = p.noDate ? NO_DAY : Number(p.date.slice(8, 10));
      const rp = { ...p, date: fixedStartDate(t, p, new Date(line.createdAt), monthOf(line.date)) };
      const newRule = createRecurring(rp, day);
      if (p.time) setRuleReminder(newRule, JSON.stringify({ time: p.time, alerts: null, v: 2 }));
      refreshFixed();
      reload();
      showToast({ message: `Ora è fissa: ${p.description || 'spesa'}, ${ruleLabel(day, p.every, ymOf(rp.date), p.unit, rp.date)}` });
      return;
    }
    // Fissa con una data di un mese prima scritta nel testo: il testo nuovo resta qui, la fissa parte da quella data
    const undoFixed = line.recurringId !== null ? snapshotRule(line.recurringId) : undefined;
    if (p.hasExplicitDate && restartsFixed(line, p.date) && p.kind !== 'balance') {
      const raw = instanceRaw({ ...p, kind: p.kind, amountCents: p.amountCents ?? 0 });
      updateLine(line.id, { ...p, date: line.date, raw }, line.status);
      startFixedFrom(line, p.date, undoFixed);
      return;
    }
    if (p.tag && p.tag !== line.tag) {
      clearPosition(line.id);
      reveal(p.tag);
    }
    updateLine(line.id, p, moved ? statusForNew(p, todayIso()) : statusAfterEdit(line, p, todayIso()));
    if (p.kind === 'balance') setHasAccount(true);
    if (p.time) {
      // ora scritta nel testo: la tengo per gli avvisi (gli avvisi scelti restano)
      const prev = parseLineAlerts(line.reminder);
      setLineReminder(line.id, JSON.stringify({ time: p.time, alerts: prev?.alerts ?? null, v: 2 }));
    }
    reload();
    sync(line.id);
    notifyIfMoved(p.date, undoEdit(line));
  };

  // Android: la tastiera non fa scorrere la nota da sola. Appena si apre porto in vista la riga in cui scrivo.
  useEffect(() => {
    if (Platform.OS === 'ios' || !keyboardUp) return;
    const t = setTimeout(() => {
      const field = TextInput.State.currentlyFocusedInput();
      rootBox.current?.measureInWindow((_x, top, _w, height) =>
        field?.measureInWindow((_fx, y, _fw, h) => {
          const over = y - top + h + 8 - (height - keyboardHeight - BAR_H);
          if (over > 0) listRef.current?.scrollToOffset({ offset: scrollY.current + over, animated: true });
        }));
    }, 50);
    return () => clearTimeout(t);
  }, [keyboardUp, keyboardHeight]);

  /** Con la tastiera aperta, la riga appena aperta non deve finirci sotto. */
  const keepVisible = (id: number) =>
    requestAnimationFrame(() =>
      rowRefs.current.get(id)?.measureInWindow((_x, y, _w, h) => {
        const over = y + h + 8 - (Dimensions.get('window').height - keyboardHeight - BAR_H);
        if (keyboardUp && over > 0) listRef.current?.scrollToOffset({ offset: scrollY.current + over, animated: true });
      }));

  /** Invio su una riga: la salvo e ne apro una vuota subito sotto, nella stessa categoria. */
  const enterAfter = (row: Line, text: string) => {
    endEdit(row, text);
    const order = linesOf(shownNow());
    const cur = order.find((l) => l.id === row.id);
    // È diventata un titolo o una fissa, o è andata in un altro mese: continuo in fondo
    if (!cur) return inputRef.current?.focus();
    let at = order.indexOf(cur);
    let tag = cur.tag;
    if (cur.recurringId !== null) {
      // Le fisse stanno tutte in alto: la riga nuova è la prima sotto di loro
      at = order.filter((l) => l.recurringId !== null).length - 1;
      tag = null;
    } else if (tag && isBlank(cur)) {
      // Riga saltata in fondo a una categoria: la categoria finisce lì
      const same = order.filter((l) => l.tag === tag && l.recurringId === null);
      if (same[same.length - 1].id === cur.id && same.some((l) => !isBlank(l))) {
        clearTag(cur.id);
        tag = null;
      }
    }
    const id = insertBlank(parseLine('', new Date(), month).date, tag);
    const ids = order.map((l) => l.id);
    ids.splice(at + 1, 0, id);
    setPositions(ids);
    openTag.current = null;
    setEditingId(id);
    reload();
    keepVisible(id);
  };

  /** Cancella su una riga vuota: sparisce (se era una voce, con "Annulla") e il cursore torna a quella sopra. */
  const backspaceAt = (row: Line) => {
    const order = linesOf(shownNow());
    const above = order[order.findIndex((l) => l.id === row.id) - 1];
    if (isBlank(row)) {
      deleteLine(row.id);
      reload();
    } else remove(row);
    if (above && above.recurringId === null) reveal(above.tag);
    setEditingId(above?.id ?? null);
    if (above) keepVisible(above.id);
  };

  /** Cancella nella riga nuova in fondo, ancora vuota: il cursore torna all'ultima riga scritta. */
  const backspaceAtBottom = () => {
    const its = shownNow();
    const last = its[its.length - 1];
    if (last?.type !== 'line') return;
    if (last.line.recurringId === null) reveal(last.line.tag);
    setEditingId(last.line.id);
    keepVisible(last.line.id);
  };

  /**
   * Vero se con questa data la fissa riparte, e i mesi dopo la seguono: la data è un'altra, oppure è la stessa ma la
   * fissa era ferma (↻ → Ferma), scritta due volte, o cancellata in un mese dopo (ricompare anche lì).
   */
  const restartsFixed = (line: Line, date: string): boolean => {
    if (line.recurringId === null) return false;
    const rule = listRecurring().find((r) => r.id === line.recurringId);
    if (!rule) return ruleDay(line.recurringId) !== null; // la regola c'è ma è ferma
    return date !== line.date || ymOf(date) < rule.startYm || twinsOf(rule.id).length > 0 || hasDeletedAfter(rule.id, line.date);
  };

  /** "In realtà è dal 10 ottobre": la fissa parte da quella data e compare in tutti i mesi dopo. */
  const startFixedFrom = (line: Line, date: string, undo?: () => void): boolean => {
    if (line.recurringId === null || !restartsFixed(line, date)) return false;
    const ruleId = line.recurringId;
    const restore = undo ?? snapshotRule(ruleId);
    startRuleFrom(ruleId, line.id, date, todayIso()).forEach((l) => cancelReminder(l));
    refreshFixed();
    plannedOfRule(ruleId, todayIso()).forEach((id) => sync(id)); // avvisi sul nuovo giorno
    reload();
    const m = monthOf(date);
    showToast({
      message: `${line.description || 'Fissa'}: dal ${Number(date.slice(8, 10))} ${monthName(m.m)} ${m.y}, in tutti i mesi dopo`,
      actionLabel: 'Annulla',
      onAction: () => {
        const planned = () => plannedOfRule(ruleId, todayIso());
        planned().forEach((id) => {
          const l = getLine(id);
          if (l) cancelReminder(l);
        });
        restore();
        planned().forEach((id) => sync(id));
        setRules(listRecurring());
        reload();
        setToast(null);
      },
    });
    return true;
  };

  /** Pallino: la prevista diventa fatta (con possibilità di annullare). */
  const markDone = (line: Line) => {
    setStatus(line.id, 'done');
    if (line.checkbox != null) setCheckbox(line.id, 1); // il pallino resta, spuntato
    reload();
    sync(line.id);
    showToast({
      message: 'Segnata come fatta',
      actionLabel: 'Annulla',
      onAction: () => {
        setStatus(line.id, 'planned');
        if (line.checkbox != null) setCheckbox(line.id, 0);
        reload();
        sync(line.id);
        setToast(null);
      },
    });
  };

  /** Cifra vera al posto della stima. */
  /** Data cambiata toccando il giorno: capisce "25/12", "il 20", "domani", "sabato"… */
  const changeDate = (line: Line, text: string) => {
    const probe = parseLine(`x 1 ${text}`, new Date(), monthOf(line.date));
    if (!probe.hasExplicitDate) {
      showToast({ message: 'Data non valida: es. 25/12 · il 20 · domani' });
      return;
    }
    if (startFixedFrom(line, probe.date)) return;
    const today = todayIso();
    const future = probe.date > today;
    // Giorno futuro = prevista (o fissa da pagare); oggi o passato = già spesa.
    const status = line.kind === 'note' && line.recurringId === null ? 'done' : future ? 'planned' : 'done';
    // Testo senza le vecchie parole di data (la data ora è salvata a parte), così una modifica successiva non la sposta.
    const raw = line.amountCents !== null && (line.kind === 'expense' || line.kind === 'income')
      ? instanceRaw({ ...line, kind: line.kind, amountCents: line.amountCents, tag: line.raw.includes('#') ? line.tag : null })
      : line.raw;
    setDate(line.id, probe.date, status, raw, true);
    reload();
    sync(line.id);
    notifyIfMoved(probe.date, () => {
      setDate(line.id, line.date, line.status, line.raw, line.ownDate);
      reload();
      sync(line.id);
    });
  };

  /**
   * Importo cambiato toccando la cifra. Lo rileggo con le regole della nota:
   * "47,80" → preciso, "~60" / "60?" / "50-70" → resta una stima. Spesa o entrata non cambia.
   */
  const changeAmount = (line: Line, text: string) => {
    const amount = text.replace(/^[+\-−]\s*/, '');
    const probe = parseLine(`x ${amount}`);
    if (probe.amountCents === null) {
      showToast({ message: 'Cifra non valida: es. 12,50 · ~50 · 50-60' });
      return;
    }
    const raw = [line.description, `${line.kind === 'income' ? '+' : ''}${amount}`, line.tag && line.raw.includes('#') ? `#${line.tag}` : '']
      .filter(Boolean)
      .join(' ');
    const p = reparse(line, raw);
    updateLine(line.id, p, statusAfterEdit(line, p, todayIso()));
    reload();
    sync(line.id);
  };

  const totals = useMemo(() => monthTotals(lines), [lines]);

  /** Conto: salvo una riga "saldo" con la data di oggi; da lì partono i calcoli. */
  const saveAccount = (cents: number) => {
    // stesso giorno del saldo che c'era (se l'avevo spostato indietro resta lì); il primo è di oggi
    insertBalance(cents, breakdown.anchor?.date ?? todayIso(), `saldo ${formatNumber(cents)}`);
    // Primo saldo: chiudo. Saldo cambiato dal calcolo: resto lì e vedo il calcolo aggiornato.
    if (!hasAccount) setAccountOpen(false);
    setHasAccount(true);
    reload();
    tourDid('account');
    showToast({ message: `Saldo conto: ${formatEuro(cents)}` });
  };
  const title = formatMonth(month.y, month.m, -1); // anno sempre visibile: "Dicembre 2026"

  const now = currentMonth();
  const position: MonthPosition = sameMonth(month, now) ? 'current'
    : month.y * 12 + month.m < now.y * 12 + now.m ? 'past' : 'future';
  const balanceNow = useMemo(
    () => balanceAt(movements, today, false),
    [movements, today],
  );
  // Interruttori in Saldo conto: già spese, previste e fisse contano nel saldo totale (salvati).
  const [countSpent, setCountSpent] = useState(() => getSetting('countSpent') !== '0');
  const [countPlanned, setCountPlanned] = useState(() => getSetting('countPlanned') !== '0');
  const [countFixed, setCountFixed] = useState(() => getSetting('countFixed') !== '0');
  const balanceEnd = useMemo(() => {
    const off = new Set<number>();
    for (const m of movements) {
      if (m.kind === 'balance') continue;
      if (m.fixed ? !countFixed : m.status === 'planned' ? !countPlanned : !countSpent) off.add(m.id);
    }
    return balanceAt(movements, monthEnd(month), true, off);
  }, [movements, month, countSpent, countPlanned, countFixed]);
  // Com'è calcolato il saldo a fine mese: saldo impostato + movimenti dopo (anche quelli tolti)
  const breakdown = useMemo(() => balanceItems(movements, monthEnd(month)), [movements, month]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <View
        ref={rootBox}
        collapsable={false}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setBox((b) => ({ w, h, full: b.w === w ? Math.max(b.full, h) : h }));
        }}
      />
      <StatusBar style="auto" />
      <View style={styles.flex}>
        <View style={styles.flex} {...monthPan.panHandlers}>
          <MonthHeader
            title={title}
            totals={totals}
            position={position}
            balanceToday={balanceNow}
            balanceEnd={balanceEnd}
            hasAccount={hasAccount}
            theme={theme}
            onPrev={() => goMonth(-1)}
            onNext={() => goMonth(1)}
            onTitlePress={openCalendar}
            onDetail={openDetail}
            hasFixed={rules.length > 0}
            onUndo={canStep.undo ? () => stepBy('past') : undefined}
            onRedo={canStep.redo ? () => stepBy('future') : undefined}
            onAccountPress={() => {
              setEditingId(null);
              setAccountOpen(true);
            }}
          />
          <View
            ref={listWrap}
            style={styles.flex}
            // Mentre trascino (una riga, o la selezione) prendo io il dito: niente scroll, niente swipe
            onMoveShouldSetResponderCapture={() => drag.current.active || lift.current.active}
            onResponderTerminationRequest={() => !drag.current.active && !lift.current.active}
            onResponderMove={(e) => {
              moveDrag(e.nativeEvent.pageY);
              moveLift(e.nativeEvent.pageY);
            }}
            onResponderRelease={() => {
              endDrag();
              endLift(true);
            }}
            onResponderTerminate={() => {
              endDrag();
              endLift(false);
            }}
            onTouchEnd={() => {
              endDrag();
              endLift(true);
            }}
            onTouchCancel={() => {
              endDrag();
              endLift(false);
            }}
          >
          <FlatList
            ref={listRef}
            data={listData}
            scrollEnabled={scrollOn}
            onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={16}
            initialNumToRender={60}
            keyExtractor={keyOf}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            // spazio per la barra sopra la tastiera, così l'ultima riga non ci finisce sotto
            // (su iPhone la tastiera la conta già da solo)
            contentContainerStyle={{ paddingBottom: keyboardUp ? BAR_H + (Platform.OS === 'ios' ? 0 : keyboardHeight) : 0 }}
            onScrollToIndexFailed={({ index, averageItemLength }) =>
              listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: true })
            }
            renderItem={({ item: it, index }) => {
              // Riga sottile dove andrà la voce che sto trascinando
              const mark = lifted && (dropAfter === index || (dropAfter === -1 && index === 0))
                ? <View pointerEvents="none" style={[styles.dropMark, dropAfter === -1 ? { top: 0 } : { bottom: 0 }, { backgroundColor: theme.accent }]} />
                : null;
              if (it.type === 'fixedHeader') return null;
              if (it.type === 'header') {
                return (
                  <View
                    collapsable={false}
                    style={lifted?.tag === it.tag && styles.liftedRow}
                    ref={(r) => {
                      if (r) headRefs.current.set(it.tag, r);
                      else headRefs.current.delete(it.tag);
                    }}
                  >
                  <GroupHeader
                    tag={it.tag}
                    total={it.total}
                    approx={it.approx}
                    color={it.color}
                    theme={theme}
                    date={it.date && it.date > today ? it.date : null}
                    onOpenDate={() => setDayPick({ mode: 'tag', id: null, y: 0, start: it.date ?? undefined, tag: it.tag })}
                    onDelete={() => removeGroup(it.tag)}
                    onSave={(text, c) => editTitle(it.tag, text, c, it.color)}
                    selecting={selection !== null}
                    selected={groupIds(it.tag).length > 0 && groupIds(it.tag).every((id) => selection?.has(id))}
                    onToggleSelect={() => toggleGroup(it.tag)}
                    onLongPress={(y) => startLift(it.tag, y)}
                    closed={closedTags.has(it.tag)}
                    onToggleClosed={it.empty ? undefined : () => toggleClosed(it.tag, !closedTags.has(it.tag))}
                    onFocus={() => (activeInput.current = null)}
                  />
                  {mark}
                  </View>
                );
              }
              const item = it.line;
              return (
              <View
                collapsable={false}
                style={lifted?.ids.has(item.id) && styles.liftedRow}
                ref={(r) => {
                  if (r) rowRefs.current.set(item.id, r);
                  else rowRefs.current.delete(item.id);
                }}
              >
              <LineRow
                onSwipeRight={() => {
                  if (isBlank(item)) return; // sugli spazi niente pallino
                  // come in Note: scorri a destra per mettere/togliere il pallino (su una prevista, toccarlo = pagata)
                  setCheckbox(item.id, item.checkbox == null ? 0 : null);
                  reload();
                }}
                onCheckTap={() => {
                  setCheckbox(item.id, item.checkbox === 1 ? 0 : 1);
                  reload();
                }}
                onBellPress={(l, y) => setRowMenu({ y, ...buildAlertMenu(l) })}
                hasAlert={(alertsOf(item)?.alerts ?? defaultAlerts(reminderCfg)).length > 0}
                customAlert={alertsOf(item) !== null}
                onInputFocus={(api) => (activeInput.current = api)}
                onActiveStyle={setFmtOn}
                line={item}
                today={today}
                editing={editingId === item.id}
                highlighted={highlightId === item.id}
                excluded={!item.inForecast}
                theme={theme}
                onStartEdit={() => setEditingId(item.id)}
                onEndEdit={(text) => endEdit(item, text)}
                onEnter={(text) => enterAfter(item, text)}
                onBackspaceEmpty={() => backspaceAt(item)}
                onDelete={() => remove(item)}
                onMarkDone={() => markDone(item)}
                onAmountText={(text) => changeAmount(item, text)}
                onDateText={(text) => changeDate(item, text)}
                onCounts={() => {
                  setCounts(item, nextCounts(item));
                  reload();
                }}
                onEditDate={(text) => dateFromRow(item, text)}
                onOpenDate={() => setDayPick({ mode: 'date', id: item.id, y: 0, start: item.date })}
                noDate={item.recurringId !== null && noDayRules.has(item.recurringId)}
                selecting={selection !== null}
                selected={selection?.has(item.id) ?? false}
                // Mentre seleziono: da una riga già scelta le sposto tutte, da un'altra continuo a selezionare
                onLongPress={(y) => (selection !== null && !selection.has(item.id) ? startDrag(item.id) : startLift(item, y))}
                onToggleSelect={() => toggleSelect(item.id)}
                onToggleExcluded={() => {}}
                onOpenRepeat={(text, y) => startRepeat(item, text, y)}
                onOpenBell={(text, y) => bellFromRow(item, text, y)}
                onPasteLines={(text) => {
                  // Incollate più righe dentro una riga: la prima prende il posto di questa, le altre si aggiungono.
                  const [first, ...rest] = splitPasted(text);
                  setEditingId(null);
                  if (first) endEdit(item, first);
                  rest.forEach((l) => addOne(l));
                  afterAdd();
                  if (rest.length) showToast({ message: `Aggiunte ${rest.length + 1} righe` });
                }}
              />
              {mark}
              </View>
              );
            }}
            ListFooterComponent={
              <>
                <RichInput
                  ref={inputRef}
                  style={[styles.input, { color: theme.text }]}
                  baseWeight={theme.weight}
                  onFocus={() => (activeInput.current = bottomInput)}
                  onApi={(api) => (bottomRich.current = api)}
                  onActiveStyle={setFmtOn}
                  value={draft}
                  onChangeText={onDraftChange}
                  // multiline: così un testo incollato arriva con i suoi "a capo"; invio = salva la riga
                  multiline
                  scrollEnabled={false}
                  placeholder={lines.length ? '' : 'es. pizza 12,50 · palestra 35 il 5 · conad ~50 #spesa'}
                  placeholderTextColor={theme.faint}
                  autoCorrect={false}
                  submitBehavior="submit"
                  returnKeyType={Platform.OS === 'ios' ? 'default' : 'done'}
                  onSubmitEditing={submit}
                  onKeyPress={(e) => {
                    if (e.nativeEvent.key === 'Backspace' && draft === '') backspaceAtBottom();
                  }}
                />
                {/* Toccare lo spazio vuoto porta il cursore sulla riga nuova, come in Note. */}
                <Pressable style={styles.tapArea} onPress={() => inputRef.current?.focus()} />
              </>
            }
          />
          {lifted && (
            // La riga sollevata, sotto il dito
            <Animated.View pointerEvents="none" style={[styles.ghost, { backgroundColor: theme.card, transform: [{ translateY: ghostY }] }]}>
              <Text style={[styles.ghostText, { color: theme.text, fontWeight: theme.weight }]} numberOfLines={1}>
                {!lifted.line ? tagLabel(lifted.tag!) : lifted.line.kind === 'note' && lifted.line.recurringId === null ? stripMarks(lifted.line.raw) : lifted.line.description}
              </Text>
              {!lifted.line || lifted.ids.size > 1 ? (
                <Text style={[styles.ghostAmount, { color: theme.secondary, fontWeight: theme.weight }]}>{lifted.ids.size === 1 ? '1 riga' : `${lifted.ids.size} righe`}</Text>
              ) : lifted.line.amountCents !== null && (
                <Text style={[styles.ghostAmount, { color: theme.text, fontWeight: theme.weight }]}>
                  {formatLineAmount(lifted.line.kind, lifted.line.amountCents, lifted.line.isEstimate, lifted.line.rangeCents)}
                </Text>
              )}
            </Animated.View>
          )}
          </View>
        </View>
        {selection !== null && (
          <View style={[styles.toastWrap, { bottom: keyboardUp ? keyboardHeight + BAR_H : insets.bottom }]}>
            <View style={[styles.selBar, { backgroundColor: theme.toastBg }]}>
              <View style={styles.selHead}>
                <Text style={[styles.selCount, { color: theme.toastText }]}>
                  {selection.size === 1 ? '1 selezionata' : `${selection.size} selezionate`}
                </Text>
                <Pressable onPress={sortByDate} hitSlop={8}>
                  <Text style={[styles.selCount, { color: theme.toastText }]}>Riordina</Text>
                </Pressable>
              </View>
              <View style={styles.selActions}>
                <Pressable
                  onPress={() => setSelection(selection.size === lines.length ? null : new Set(lines.map((l) => l.id)))}
                  hitSlop={8}
                >
                  <Text style={[styles.selAction, { color: theme.toastText }]}>{selection.size === lines.length ? 'Nessuna' : 'Tutte'}</Text>
                </Pressable>
                <Pressable onPress={copySelected} hitSlop={8}>
                  <Text style={[styles.selAction, { color: theme.toastText }]}>Copia</Text>
                </Pressable>
                <Pressable onPress={toggleSelectedForecast} hitSlop={8}>
                  <Text style={[styles.selAction, { color: theme.toastText }]}>Non contare</Text>
                </Pressable>
                <Pressable onPress={deleteSelected} hitSlop={8}>
                  <Text style={[styles.selAction, { color: theme.danger }]}>Elimina</Text>
                </Pressable>
                <Pressable onPress={() => setSelection(null)} hitSlop={8}>
                  <Text style={[styles.selAction, styles.selDone, { color: theme.orange }]}>Fine</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
        {toast && selection === null && (
          <View style={[styles.toastWrap, { bottom: keyboardUp ? keyboardHeight + BAR_H : insets.bottom }]} pointerEvents="box-none">
            <Toast {...toast} theme={theme} />
          </View>
        )}
      </View>
      <DetailSheet
        kind={detail}
        month={month}
        prevMonth={shiftMonth(month, -1)}
        lines={lines}
        prevLines={prevLines}
        theme={theme}
        onToggleForecast={toggleForecast}
        onAdd={addFromDetail}
        onManageFixed={() => {
          // dall'elenco "Fisse" del mese all'elenco di tutte le spese fisse
          setDetail(null);
          setRules(listRecurring());
          setFixedOpen(true);
        }}
        onClose={(message) => {
          setDetail(null);
          if (message) showToast({ message });
        }}
        onPick={(l) => {
          // Tocco su una voce: vado al suo mese e la evidenzio.
          setDetail(null);
          setMonth(monthOf(l.date));
          setHighlightId(l.id);
        }}
      />
      <RepeatSheet
        target={repeat?.target ?? null}
        theme={theme}
        today={todayIso()}
        onAskCustom={askCustomRepeat}
        onSave={saveRepeat}
        onStop={stopRepeat}
        onUnrepeat={unrepeat}
        onClose={() => setRepeat(null)}
      />
      <FixedSheet
        visible={fixedOpen}
        rules={rules}
        tagColors={tagColors}
        theme={theme}
        onClose={() => setFixedOpen(false)}
        onStop={(r) => {
          stopRecurring(r.id, todayIso()).forEach((l) => cancelReminder(l));
          setRules(listRecurring());
          reload();
        }}
        onSchedule={(r, unit, every) => applySchedule(r, unit, every, nextDateOf(r))}
        onCustom={(r) => {
          // chiudo l'elenco, poi apro le rotelle (due finestre insieme sull'iPhone non si aprono)
          setFixedOpen(false);
          setTimeout(() => askCustomRepeat((u, n) => applySchedule(r, u, n, nextDateOf(r)), { unit: r.unit ?? 'month', every: r.every }), 400);
        }}
      />
      <CustomRepeatSheet
        start={customRepeat?.start ?? null}
        theme={theme}
        onClose={() => setCustomRepeat(null)}
        onSave={(u, n) => {
          const done = customRepeat?.done;
          setCustomRepeat(null);
          done?.(u, n);
        }}
      />
      <CustomAlertSheet
        start={customAlert?.start ?? null}
        today={todayIso()}
        theme={theme}
        onClose={() => setCustomAlert(null)}
        onSave={saveCustomAlert}
      />
      <DayPicker
        key={dayPick ? `dp${dayPick.mode}${dayPick.id}` : 'dp'}
        visible={dayPick !== null}
        title={dayPick?.mode === 'repeat' || dayPick?.mode === 'tag' ? 'Che giorno?' : dayPick?.mode === 'saldo' ? 'Di che giorno è il saldo?' : undefined}
        allowPast={dayPick?.mode === 'repeat' || dayPick?.mode === 'saldo' || dayPick?.mode === 'date'}
        onTyped={
          dayPick?.mode === 'date'
            ? (text) => {
                const l = dayPick.id !== null ? getLine(dayPick.id) : null;
                setDayPick(null);
                if (l) changeDate(l, text);
              }
            : undefined
        }
        start={dayPick?.start}
        today={todayIso()}
        theme={theme}
        onPick={pickDay}
        onClose={() => {
          if (dayPick?.mode === 'saldo') setTimeout(() => setAccountOpen(true), 400);
          setDayPick(null);
        }}
      />
      <AlertMenu
        visible={rowMenu !== null}
        anchorY={rowMenu?.y ?? 0}
        title={rowMenu?.title}
        items={rowMenu?.items ?? []}
        theme={theme}
        onClose={() => setRowMenu(null)}
      />
      <NotificationsSheet
        visible={reminderOpen}
        config={reminderCfg}
        theme={theme}
        onClose={() => setReminderOpen(false)}
        onChange={(c) => {
          setReminderConfig(c);
          setReminderCfg(c);
          resyncAll(plannedFromIds(todayIso())).catch(() => {});
        }}
      />
      <AccountSheet
        visible={accountOpen}
        current={balanceNow?.value ?? null}
        theme={theme}
        onSave={saveAccount}
        canRemove={hasAccount}
        anchor={breakdown.anchor}
        items={breakdown.items}
        today={today}
        todayValue={position === 'current' ? balanceNow : null}
        endValue={balanceEnd}
        endLabel={`Saldo a fine ${monthName(month.m)}`}
        countSpent={countSpent}
        onCountSpent={(on) => {
          setCountSpent(on);
          setSetting('countSpent', on ? '1' : '0');
        }}
        countPlanned={countPlanned}
        countFixed={countFixed}
        onCountPlanned={(on) => {
          setCountPlanned(on);
          setSetting('countPlanned', on ? '1' : '0');
        }}
        onCountFixed={(on) => {
          setCountFixed(on);
          setSetting('countFixed', on ? '1' : '0');
        }}
        onPickDate={() => {
          const a = breakdown.anchor;
          if (!a) return;
          // chiudo il foglio, scelgo il giorno, poi lo riapro
          setAccountOpen(false);
          setTimeout(() => setDayPick({ mode: 'saldo', id: a.id, y: 0, start: a.date }), 400);
        }}
        onToggle={(id) => {
          const l = getLine(id);
          if (!l) return;
          setInForecast(id, !l.inForecast);
          if (l.status === 'planned') sync(id);
          reload();
        }}
        onRemove={() => {
          deleteBalances();
          setHasAccount(false);
          setAccountOpen(false);
          reload();
          showToast({ message: 'Saldo conto tolto' });
        }}
        onClose={() => setAccountOpen(false)}
      />
      <TourBubble place="note" theme={theme} keyboard={keyboardUp ? keyboardHeight + BAR_H : 0} />
      <CalendarSheet
        visible={calendarOpen}
        selected={month}
        current={now}
        summaries={summaries}
        rules={rules}
        planned={calPlanned}
        theme={theme}
        onPick={(m) => {
          setMonth(m);
          setCalendarOpen(false);
        }}
        onRestore={({ line }) => {
          // Eliminati di recente: la voce torna al suo posto e ci vado
          restoreFromTrash(line.id);
          sync(line.id);
          reload();
          setMonth(monthOf(line.date));
          setHighlightId(line.id);
          setCalendarOpen(false);
        }}
        onLesson={(n) => {
          setCalendarOpen(false);
          setMonth(currentMonth());
          openLesson(n);
        }}
        onPickLine={(l) => {
          // Risultato della ricerca: vado al suo mese e la riga si accende
          setMonth(monthOf(l.date));
          setHighlightId(l.id);
          setCalendarOpen(false);
        }}
        onClose={() => setCalendarOpen(false)}
      />
      {/* Barra sopra la tastiera, come in Note: stile del testo, avviso e ripeti della riga che sto scrivendo. Disegnata da noi appena sopra la tastiera (la barra "accessoria" di iOS non compariva). */}
      {keyboardUp && (
        <View style={[styles.fmtBar, styles.fmtFloat, { bottom: keyboardHeight, backgroundColor: theme.card, borderTopColor: theme.separator }]}>
          {(['b', 'i', 'u', 's'] as StyleKey[]).map((k) => {
            const on = fmtOn.includes(k);
            return (
              <Pressable
                key={k}
                onPress={() => toggleFmt(k)}
                hitSlop={6}
                style={[styles.fmtBtn, on && { backgroundColor: theme.highlight }]}
              >
                <Text style={[styles.fmtText, { color: on ? theme.orange : theme.text }, textStyleFor(k, '500')]}>
                  {k === 'b' ? 'B' : k === 'i' ? 'I' : k === 'u' ? 'U' : 'S'}
                </Text>
              </Pressable>
            );
          })}
          <View style={styles.flex} />
          <Pressable onPress={finish} hitSlop={8} style={styles.fmtBtn}>
            <Text style={[styles.fmtDone, { color: theme.orange }]}>Fine</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  input: { fontSize: 17, paddingHorizontal: 20, paddingVertical: 10, minHeight: 44 },
  tapArea: { height: 400 },
  selBar: { marginHorizontal: 12, marginBottom: 8, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  selHead: { flexDirection: 'row', justifyContent: 'space-between' },
  selCount: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  selActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selAction: { fontSize: 15, fontWeight: '600' },
  selDone: { fontWeight: '700' },
  fixedHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 4 },
  fixedTitle: { flex: 1, fontSize: 15, fontWeight: '700', letterSpacing: 0.6 },
  fixedTotal: { fontSize: 15, fontVariant: ['tabular-nums'] },
  liftedRow: { opacity: 0.25 },
  dropMark: { position: 'absolute', left: 20, right: 20, height: 2, borderRadius: 1 },
  ghost: {
    position: 'absolute', left: 12, right: 12, minHeight: 44, top: 0, paddingHorizontal: 12, borderRadius: 10,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  ghostText: { flex: 1, fontSize: 17 },
  ghostAmount: { fontSize: 17, fontVariant: ['tabular-nums'] },
  toastWrap: { position: 'absolute', left: 0, right: 0 },
  fmtFloat: { position: 'absolute', left: 0, right: 0, height: BAR_H },
  fmtBar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  fmtBtn: { minWidth: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  fmtText: { fontSize: 18 },
  toolCircle: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5 },
  fmtDone: { fontSize: 16, fontWeight: '600' },
});
