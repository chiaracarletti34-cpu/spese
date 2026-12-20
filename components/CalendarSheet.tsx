// Calendario come quello di Apple: anni con i 12 mesi in miniatura → tocco su un mese → mese giorno per giorno.
// Da ogni anno: "Bilancio di fine anno".
import { useEffect, useMemo, useState } from 'react';
import { useSwipeMonth } from '../lib/useSwipeMonth';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hasBalance, listMonth, listMovements, projectedFixed, type CalendarItem, type MonthSummary, type RecurringRule } from '../db';
import { balanceAt } from '../lib/balance';
import { ruleOccurrences } from '../lib/recurring';
import { monthEnd, shiftMonth, todayIso } from '../lib/dates';
import { monthBalance, type BalanceLine } from '../lib/monthBalance';
import { MonthBalanceView, type AccountView } from './MonthBalanceView';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';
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
  onClose: () => void;
}

const ymOf = (m: MonthRef) => `${m.y}-${String(m.m).padStart(2, '0')}`;

export function CalendarSheet({ visible, selected, current, summaries, rules, planned, theme, onPick, onClose }: Props) {
  // Tutti gli anni con dati, più sempre l'anno precedente, quello corrente e i due successivi.
  const years = useMemo(() => {
    const ys = summaries.map((s) => Number(s.ym.slice(0, 4)));
    const from = Math.min(current.y - 1, selected.y, ...ys);
    const to = Math.max(current.y + 2, selected.y, ...ys);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }, [summaries, current.y, selected.y]);

  const [dayView, setDayView] = useState<MonthRef | null>(null);
  const [yearView, setYearView] = useState<number | null>(null);
  const [focusYear, setFocusYear] = useState(selected.y);
  useEffect(() => {
    if (visible) {
      // Come su Apple: si apre sul mese che sto guardando, giorno per giorno; "‹ anno" porta alla vista anno.
      setDayView(selected);
      setYearView(null);
    }
  }, [visible, selected]);

  const today = { ...current, d: new Date().getDate() };

  /** Voci di un mese: fisse sul loro giorno (s.d. sul giorno 1), previste sul loro. */
  const dayItems = (mr: MonthRef): DayItem[] => {
    const ym = ymOf(mr);
    const out: DayItem[] = [];
    // Solo soldi: i promemoria fissi senza cifra non vanno nel calendario.
    for (const r of rules) {
      if (r.kind === 'note' || r.amountCents === null) continue;
      for (const o of ruleOccurrences(r, ym)) {
        if (o.date.slice(0, 7) !== ym) continue;
        const d = r.unit !== 'month' ? Number(o.date.slice(8, 10)) : r.day;
        out.push({ day: d, description: r.description || 'spesa', amountCents: r.amountCents, isEstimate: r.isEstimate, fixed: true, noDate: r.unit === 'month' && r.day === 0 });
      }
    }
    for (const p of planned) {
      if (p.ym === ym) out.push({ day: p.day, description: p.description, amountCents: p.amountCents, isEstimate: p.isEstimate, fixed: false, noDate: false });
    }
    return out.sort((a, b) => (a.noDate ? 0 : a.day) - (b.noDate ? 0 : b.day));
  };

  // Puntini nella vista anno: giorno → fissa (blu) o prevista (arancione, ha la precedenza).
  const marks = useMemo(() => {
    const map = new Map<string, 'fixed' | 'planned'>();
    const lastYm = `${years[years.length - 1]}-12`;
    for (const r of rules) {
      if (r.kind === 'note' || r.amountCents === null) continue;
      for (const o of ruleOccurrences(r, lastYm)) {
        const ym = o.date.slice(0, 7);
        const d = r.unit === 'month' && r.day === 0 ? 1 : Number(o.date.slice(8, 10));
        map.set(`${ym}-${String(d).padStart(2, '0')}`, 'fixed');
      }
    }
    for (const p of planned) map.set(`${p.ym}-${String(p.day).padStart(2, '0')}`, 'planned');
    return map;
  }, [rules, planned, years]);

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
        onOpenBalance={() => setBalanceView(dayView)}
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
        <View style={styles.flex} {...swipe}>{body}</View>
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
  todayBtn: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  barBtn: { fontSize: 16 },
  bold: { fontWeight: '600' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendGap: { marginLeft: 10 },
  legendText: { fontSize: 13 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
