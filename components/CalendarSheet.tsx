// Calendario come quello di Apple: anni con i 12 mesi in miniatura → tocco su un mese → mese giorno per giorno.
// Da ogni anno: "Bilancio di fine anno".
import { useEffect, useMemo, useState } from 'react';
import { useSwipeMonth } from '../lib/useSwipeMonth';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { allLines, fixedForCalendar, listTrash, hasBalance, listMonth, listMovements, projectedFixed, type CalendarItem, type Line, type MonthSummary, type RecurringRule, type TrashItem } from '../db';
import { balanceAt } from '../lib/balance';
import { calendarYears, monthEnd, shiftMonth, todayIso } from '../lib/dates';
import { monthBalance, type BalanceLine } from '../lib/monthBalance';
import { MonthBalanceView, type AccountView } from './MonthBalanceView';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';
import { NO_DAY } from '../lib/recurring';
import { searchLines } from '../lib/search';
import { monthStatement, yearStatement, type StatementLine } from '../lib/statement';
import type { Backup } from '../db/backup';
import { leaveCalendar, tourDid, tourRef } from '../lib/tour';
import { BackupView } from './BackupView';
import { TourBubble } from './TourBubble';
import { TutorialView } from './TutorialView';
import { SearchResults } from './SearchResults';
import { TrashView } from './TrashView';
import { YearSummary } from './YearSummary';
import { MonthDays, type DayItem } from './MonthDays';
import { YEAR_BLOCK_HEIGHT, YearGrid } from './YearGrid';

interface Props {
  visible: boolean;
  selected: MonthRef;
  current: MonthRef;
  summaries: MonthSummary[];
  /** Spese fisse attive: in blu sul loro giorno. */
  rules: RecurringRule[];
  /** Previste non fisse: in arancione sul loro giorno. */
  planned: CalendarItem[];
  theme: Theme;
  onPick: (m: MonthRef) => void;
  /** Riga trovata con la ricerca. */
  onPickLine: (l: Line) => void;
  /** Voce rimessa da "Eliminati di recente". */
  onRestore: (t: TrashItem) => void;
  /** "Copia dei dati": sostituisce tutto. */
  onReplace: (b: Backup) => void;
  /** "Tutorial": lezione da far ripartire nella nota. */
  onLesson: (n: number) => void;
  onClose: () => void;
}

const ymOf = (m: MonthRef) => `${m.y}-${String(m.m).padStart(2, '0')}`;

export function CalendarSheet({ visible, selected, current, summaries, rules, planned, theme, onPick, onPickLine, onRestore, onReplace, onLesson, onClose }: Props) {
  const [dayView, setDayView] = useState<MonthRef | null>(null);
  const [yearView, setYearView] = useState<number | null>(null);
  const [trash, setTrash] = useState<TrashItem[] | null>(null); // null = non sto guardando gli eliminati
  const [backup, setBackup] = useState(false); // sto guardando "Copia dei dati"
  const [tutorial, setTutorial] = useState(false); // sto guardando l'elenco delle lezioni
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!visible) leaveCalendar();
  }, [visible]);
  const [focusYear, setFocusYear] = useState(selected.y);
  const viewYear = dayView?.y ?? selected.y;
  const years = useMemo(
    () => calendarYears(current.y, [selected.y, viewYear, focusYear, ...summaries.map((m) => Number(m.ym.slice(0, 4)))]),
    [summaries, current.y, selected.y, viewYear, focusYear],
  );
  useEffect(() => {
    if (visible) {
      // Come su Apple: si apre sul mese che sto guardando, giorno per giorno; "‹ anno" porta alla vista anno.
      setDayView(selected);
      setYearView(null);
      setQuery('');
      setTrash(null);
      setBackup(false);
      setTutorial(false);
    }
  }, [visible, selected]);

  // Cerca: finché c'è del testo, i risultati prendono il posto del calendario
  const notes = useMemo(() => (visible ? allLines() : []), [visible]);
  const searching = query.trim() !== '';
  const results = useMemo(() => searchLines(notes, query), [notes, query]);

  const today = { ...current, d: new Date().getDate() };

  // Fisse lette dal database a ogni apertura: righe già create + mesi futuri non ancora creati.
  const fixedItems = useMemo(() => {
    if (!visible) return [];
    const lastYm = `${years[years.length - 1]}-12`;
    return [...fixedForCalendar(), ...projectedFixed(lastYm)].filter((f) => f.amountCents !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, rules, planned, summaries, years]);

  /** Voci di un mese: fisse sul loro giorno (s.d. sul giorno 1), previste sul loro. */
  const dayItems = (mr: MonthRef): DayItem[] => {
    const ym = ymOf(mr);
    const out: DayItem[] = [];
    // Fisse: le righe salvate (come nelle pagine) + quelle dei mesi non ancora creati. Solo soldi.
    for (const f of fixedItems) {
      if (f.ym === ym) out.push({ day: f.noDate ? 0 : f.day, description: f.description, amountCents: f.amountCents, isEstimate: f.isEstimate, fixed: true, noDate: f.noDate });
    }
    for (const p of planned) {
      if (p.ym === ym) out.push({ day: p.day, description: p.description, amountCents: p.amountCents, isEstimate: p.isEstimate, fixed: false, noDate: false });
    }
    return out.sort((a, b) => (a.noDate ? 0 : a.day) - (b.noDate ? 0 : b.day));
  };

  // Puntini nella vista anno: giorno → fissa (blu) o prevista (arancione, ha la precedenza).
  const marks = useMemo(() => {
    const map = new Map<string, 'fixed' | 'planned'>();
    for (const f of fixedItems) map.set(`${f.ym}-${String(f.noDate ? 1 : f.day).padStart(2, '0')}`, 'fixed');
    for (const p of planned) map.set(`${p.ym}-${String(p.day).padStart(2, '0')}`, 'planned');
    return map;
  }, [fixedItems, planned]);

  /** Bilancio completo del mese: righe del mese + fisse non ancora create; conto a fine mese se impostato. */
  const fullBalance = (mr: MonthRef) => {
    const ym = ymOf(mr);
    const proj = projectedFixed(ym);
    const lines: BalanceLine[] = [
      ...listMonth(mr),
      ...proj
        .filter((pf) => pf.ym === ym)
        .map((pf): BalanceLine => ({
          kind: pf.amountCents >= 0 ? 'expense' : 'income',
          amountCents: pf.amountCents,
          isEstimate: pf.isEstimate,
          status: 'planned',
          recurringId: -1,
        })),
    ];
    const data = monthBalance(lines);
    let account: AccountView | null = null;
    if (hasBalance()) {
      const movs = listMovements();
      const b = balanceAt(movs, monthEnd(mr), true);
      if (b) {
        const extra = proj.reduce((a, pf) => a + pf.amountCents, 0); // fisse non ancora create fino a questo mese
        const isCurrent = mr.y === current.y && mr.m === current.m;
        account = {
          today: isCurrent ? balanceAt(movs, todayIso(), false)?.value ?? null : null,
          end: b.value - extra,
          worst: b.worst - extra,
          best: b.best - extra,
          approx: b.approx || proj.length > 0,
        };
      }
    }
    return { data, account };
  };
  /** Righe dell'estratto conto: quelle del mese + le fisse non ancora create. */
  const statementLines = (mr: MonthRef): StatementLine[] => {
    const ym = ymOf(mr);
    const noDay = new Set(rules.filter((r) => r.day === NO_DAY).map((r) => r.id));
    return [
      ...listMonth(mr).map((l) => ({ ...l, noDate: l.recurringId !== null && noDay.has(l.recurringId) })),
      ...projectedFixed(ym).filter((f) => f.ym === ym).map((f): StatementLine => ({
        description: f.description, kind: f.amountCents >= 0 ? 'expense' : 'income', amountCents: f.amountCents, isEstimate: f.isEstimate,
        date: `${ym}-${String(f.day).padStart(2, '0')}`, tag: null, status: 'planned', recurringId: -1, inForecast: true, noDate: f.noDate,
      })),
    ];
  };
  const [balanceView, setBalanceView] = useState<MonthRef | null>(null);
  useEffect(() => {
    if (visible) setBalanceView(null);
  }, [visible]);
  const dayBalance = useMemo(() => (dayView ? fullBalance(dayView).data : null), [dayView, summaries, rules, planned]);

  const startIndex = Math.max(0, years.indexOf(focusYear));

  // Scorro verso sinistra = mese (o anno) dopo, verso destra = prima: su tutta la vista, non solo sui giorni.
  const step = (d: 1 | -1) => {
    if (balanceView !== null) setBalanceView(shiftMonth(balanceView, d));
    else if (yearView !== null) setYearView(yearView + d);
    else if (dayView !== null) setDayView(shiftMonth(dayView, d));
  };
  const swipe = useSwipeMonth(() => step(-1), () => step(1));

  let body;
  if (balanceView !== null) {
    const b = fullBalance(balanceView);
    body = (
      <MonthBalanceView
        month={balanceView}
        data={b.data}
        account={b.account}
        theme={theme}
        onBack={() => setBalanceView(null)}
        onOpenNote={() => onPick(balanceView)}
        statement={() => monthStatement(balanceView.y, { m: balanceView.m, lines: statementLines(balanceView) })}
      />
    );
  } else if (yearView !== null) {
    body = (
      <YearSummary
        year={yearView}
        current={current}
        theme={theme}
        onBack={() => setYearView(null)}
        onPickMonth={onPick}
        statement={() => yearStatement(yearView, Array.from({ length: 12 }, (_, i) => ({ m: i + 1, lines: statementLines({ y: yearView, m: i + 1 }) })))}
      />
    );
  } else if (dayView !== null) {
    body = (
      <MonthDays
        month={dayView}
        today={today}
        items={dayItems(dayView)}
        totalOut={dayBalance?.out ?? 0}
        totalApprox={dayBalance?.approx ?? false}
        onOpenBalance={() => {
          setBalanceView(dayView);
          tourDid('balance');
        }}
        theme={theme}
        backLabel={`‹ ${dayView.y}`}
        onBack={() => {
          setFocusYear(dayView.y);
          setDayView(null);
        }}
        onPrev={() => setDayView(shiftMonth(dayView, -1))}
        onNext={() => setDayView(shiftMonth(dayView, 1))}
        onPickDay={() => onPick(dayView)}
      />
    );
  } else {
    body = (
      <FlatList
        data={years}
        keyExtractor={(y) => String(y)}
        initialScrollIndex={startIndex}
        getItemLayout={(_, index) => ({ length: YEAR_BLOCK_HEIGHT, offset: YEAR_BLOCK_HEIGHT * index, index })}
        renderItem={({ item: y }) => (
          <YearGrid
            year={y}
            today={today}
            marks={marks}
            theme={theme}
            onPickMonth={setDayView}
            onYearBalance={() => setYearView(y)}
          />
        )}
      />
    );
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.bg }]} edges={['bottom']}>
        <View style={styles.bar}>
          <Pressable
            onPress={() => {
              setQuery('');
              setTrash(null);
              setBackup(false);
              setTutorial(false);
              setYearView(null);
              setBalanceView(null);
              setDayView(current);
            }}
            hitSlop={12}
            style={[styles.todayBtn, { backgroundColor: theme.card }]}
          >
            <Text style={[styles.barBtn, { color: theme.text }]}>Oggi</Text>
          </Pressable>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={[styles.barBtn, styles.bold, { color: theme.orange }]}>Fine</Text>
          </Pressable>
        </View>
        {trash === null && !backup && !tutorial && balanceView === null && yearView === null && (
          <TextInput
            ref={tourRef('search')}
            style={[styles.search, { backgroundColor: theme.card, color: theme.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Cerca in tutti i mesi"
            placeholderTextColor={theme.secondary}
            clearButtonMode="always"
            autoCorrect={false}
            returnKeyType="search"
          />
        )}
        {tutorial ? (
          <TutorialView theme={theme} onBack={() => setTutorial(false)} onPick={onLesson} />
        ) : backup ? (
          <BackupView theme={theme} onBack={() => setBackup(false)} onReplace={onReplace} />
        ) : trash !== null ? (
          <TrashView items={trash} theme={theme} onBack={() => setTrash(null)} onRestore={onRestore} />
        ) : searching ? (
          <View style={styles.flex}><SearchResults results={results} theme={theme} onPick={onPickLine} /></View>
        ) : (
          <View style={styles.flex} {...swipe}>{body}</View>
        )}
        {trash === null && !backup && !tutorial && !searching && balanceView === null && yearView === null && (
          <View style={styles.links}>
            <Pressable onPress={() => setTrash(listTrash())} hitSlop={4} style={styles.trash}>
              <Text style={[styles.trashText, { color: theme.secondary }]}>Eliminati di recente</Text>
            </Pressable>
            <Pressable onPress={() => setBackup(true)} hitSlop={4} style={styles.trash}>
              <Text style={[styles.trashText, { color: theme.secondary }]}>Copia dei dati</Text>
            </Pressable>
            <Pressable onPress={() => setTutorial(true)} hitSlop={4} style={styles.trash}>
              <Text style={[styles.trashText, { color: theme.secondary }]}>Tutorial</Text>
            </Pressable>
          </View>
        )}
        <TourBubble place="calendar" theme={theme} />
      </SafeAreaView>
    </Modal>
  );
}

// (export per i test)
export { ymOf as calendarYm };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  search: { height: 38, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 0, marginHorizontal: 16, marginBottom: 8, fontSize: 17 },
  links: { paddingVertical: 6 },
  trash: { alignSelf: 'center', paddingVertical: 8 },
  trashText: { fontSize: 15 },
  todayBtn: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  barBtn: { fontSize: 16 },
  bold: { fontWeight: '600' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendGap: { marginLeft: 10 },
  legendText: { fontSize: 13 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
