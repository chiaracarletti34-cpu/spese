// Il mese nel calendario. In alto il mese e le uscite del mese; la griglia dei giorni con,
// sotto il numero, l'importo del giorno (−46 / +30) e i pallini: blu fisse, arancione previste.
// In fondo il bilancio di fine mese. Swipe a destra/sinistra = mese prima/dopo. Tocco su un giorno = nota.
import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatNumber, monthName } from '../lib/format';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';
import { tourRef, useTour } from '../lib/tour';
import { useSwipeMonth } from '../lib/useSwipeMonth';

/** amountCents: spesa positiva, entrata negativa. */
export interface DayItem {
  day: number;
  description: string;
  amountCents: number;
  isEstimate: boolean;
  fixed: boolean;
  noDate: boolean;
}


interface Props {
  month: MonthRef;
  today: MonthRef & { d: number };
  items: DayItem[];
  /** Uscite totali del mese (già spese + fisse + previste) e se c'è una stima. */
  totalOut: number;
  totalApprox: boolean;
  onOpenBalance: () => void;
  theme: Theme;
  backLabel: string;
  onBack: () => void;
  onPrev: () => void;
  onNext: () => void;
  onPickDay: (day: number) => void;
}

const WEEK = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const MAX_CHIPS = 3;
const n = (c: number) => formatNumber(c, true);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function MonthDays({ month, today, items, totalOut, totalApprox, onOpenBalance, theme, backLabel, onBack, onPrev, onNext, onPickDay }: Props) {
  const days = new Date(month.y, month.m, 0).getDate();
  const firstWeekday = (new Date(month.y, month.m - 1, 1).getDay() + 6) % 7; // lunedì = 0
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  // Per giorno: uscite, entrate e che tipo c'è (le fisse senza data contano sul giorno 1)
  const byDay = new Map<number, { out: number; inc: number; fixed: boolean; planned: boolean; list: DayItem[] }>();
  for (const it of items) {
    const d = it.noDate ? 1 : Math.min(it.day, days);
    const s = byDay.get(d) ?? { out: 0, inc: 0, fixed: false, planned: false, list: [] };
    s.list.push(it);
    if (it.amountCents >= 0) {
      s.out += it.amountCents;
      if (it.fixed) s.fixed = true;
      else s.planned = true;
    } else s.inc += -it.amountCents;
    byDay.set(d, s);
  }

  // scorro verso sinistra = mese dopo, verso destra = mese prima (anche sopra i giorni da toccare)
  const swipe = useSwipeMonth(onPrev, onNext);


  const colorOf = (it: DayItem) => (it.amountCents < 0 ? theme.green : it.fixed ? theme.accent : theme.orange);
  // Il tutorial indica il bilancio, che sta in fondo: lo porto in vista
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const toBalance = useTour()?.step.target === 'balance';
  useEffect(() => {
    if (toBalance) list.current?.scrollToEnd({ animated: true });
  }, [toBalance]);

  const isToday = (d: number) => today.y === month.y && today.m === month.m && today.d === d;

  return (
    <ScrollView ref={list} contentContainerStyle={styles.content}>
      <View {...swipe}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.back}>
          <Text style={[styles.backText, { color: theme.orange }]}>{backLabel}</Text>
        </Pressable>

        <View style={styles.header}>
          <View style={[styles.flex, styles.monthRow]}>
            {/* frecce ai lati del mese: ‹ mese prima, › mese dopo (si può anche scorrere) */}
            <Pressable onPress={onPrev} hitSlop={8}>
              <Text style={[styles.arrow, { color: theme.orange }]}>‹</Text>
            </Pressable>
            <Text style={[styles.month, { color: theme.text }]} numberOfLines={1}>{capital(monthName(month.m))}</Text>
            <Pressable onPress={onNext} hitSlop={8}>
              <Text style={[styles.arrow, { color: theme.orange }]}>›</Text>
            </Pressable>
          </View>
          {totalOut > 0 && (
            <View style={styles.headTotal}>
              <Text style={[styles.headLabel, { color: theme.secondary }]}>USCITE</Text>
              <Text style={[styles.headValue, { color: theme.text }]}>{totalApprox ? '≈ ' : ''}−{n(totalOut)} €</Text>
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={styles.week}>
            {WEEK.map((w, i) => (
              <Text key={i} style={[styles.weekDay, { color: i >= 5 ? theme.faint : theme.secondary }]}>{w}</Text>
            ))}
          </View>
          {weeks.map((week, w) => (
            <View key={w} style={[styles.weekRow, w > 0 && { borderTopColor: theme.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
              {week.map((d, i) => {
                if (d === null) return <View key={i} style={styles.cell} />;
                const s = byDay.get(d);
                const today_ = isToday(d);
                return (
                  <Pressable key={i} onPress={() => onPickDay(d)} style={({ pressed }) => [styles.cell, pressed && { opacity: 0.5 }]}>
                    <View style={[styles.dayWrap, today_ && { backgroundColor: theme.orange }]}>
                      <Text style={[styles.dayNum, { color: today_ ? '#fff' : theme.text }, today_ && styles.bold]}>{d}</Text>
                    </View>
                    {s?.list.slice(0, MAX_CHIPS).map((it, k) => (
                      <View key={k} style={[styles.chip, { backgroundColor: colorOf(it) + '33', borderLeftColor: colorOf(it) }]}>
                        <Text style={[styles.chipText, { color: colorOf(it) }]} numberOfLines={1}>{it.description}</Text>
                      </View>
                    ))}
                    {s && s.list.length > MAX_CHIPS && (
                      <Text style={[styles.more, { color: theme.secondary }]}>+{s.list.length - MAX_CHIPS}</Text>
                    )}
                    {s && s.out > 0 && (
                      <Text style={[styles.dayTotal, { color: theme.secondary }]} numberOfLines={1}>−{n(s.out)} €</Text>
                    )}
                    {s && s.inc > 0 && (
                      <Text style={[styles.dayTotal, { color: theme.green }]} numberOfLines={1}>+{n(s.inc)} €</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
          <View style={styles.legend}>
            <View style={[styles.dot, { backgroundColor: theme.accent }]} />
            <Text style={[styles.legendText, { color: theme.secondary }]}>fisse</Text>
            <View style={[styles.dot, styles.legendGap, { backgroundColor: theme.orange }]} />
            <Text style={[styles.legendText, { color: theme.secondary }]}>previste</Text>
            <View style={[styles.dot, styles.legendGap, { backgroundColor: theme.green }]} />
            <Text style={[styles.legendText, { color: theme.secondary }]}>entrate</Text>
          </View>
        </View>

        <Pressable
          ref={tourRef('balance')}
          onPress={onOpenBalance}
          style={({ pressed }) => [styles.balButton, { backgroundColor: theme.card }, pressed && { opacity: 0.6 }]}
        >
          <Text style={[styles.balButtonText, { color: theme.orange }]}>Bilancio del mese</Text>
        </Pressable>

      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingBottom: 48 },
  flex: { flex: 1 },
  back: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 4 },
  backText: { fontSize: 17 },
  header: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 4, marginTop: 6, marginBottom: 14 },
  year: { fontSize: 15, fontWeight: '700', letterSpacing: 0.5 },
  month: { fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  arrow: { fontSize: 32, fontWeight: '300', paddingHorizontal: 8 },
  headTotal: { alignItems: 'flex-end', paddingBottom: 5 },
  headLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  headValue: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 1 },
  card: { borderRadius: 20, paddingHorizontal: 6, paddingTop: 12, paddingBottom: 10 },
  week: { flexDirection: 'row', marginBottom: 4 },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600' },
  weekRow: { flexDirection: 'row' },
  cell: { flex: 1, minHeight: 86, alignItems: 'center', paddingTop: 5, paddingBottom: 6, paddingHorizontal: 1.5, gap: 2 },
  chip: { alignSelf: 'stretch', borderRadius: 4, borderLeftWidth: 2, paddingHorizontal: 3, paddingVertical: 1.5 },
  chipText: { fontSize: 9.5, fontWeight: '600' },
  more: { fontSize: 9.5, fontWeight: '600' },
  dayTotal: { fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: 1 },
  balButton: { alignSelf: 'center', marginTop: 16, borderRadius: 22, paddingHorizontal: 22, paddingVertical: 11 },
  balButtonText: { fontSize: 16, fontWeight: '600' },
  dayWrap: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dayNum: { fontSize: 17, fontVariant: ['tabular-nums'] },
  bold: { fontWeight: '800' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 10 },
  legendGap: { marginLeft: 10 },
  legendText: { fontSize: 12 },
});
