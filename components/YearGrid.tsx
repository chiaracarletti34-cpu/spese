// Vista anno come il Calendario di Apple: i 12 mesi in miniatura, oggi cerchiato.
// Un puntino sotto i giorni con fisse (blu) o previste (arancione).
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { shortMonthName } from '../lib/format';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';

interface Props {
  year: number;
  today: MonthRef & { d: number };
  /** "2026-12-15" → 'fixed' | 'planned' (per il puntino) */
  marks: Map<string, 'fixed' | 'planned'>;
  theme: Theme;
  onPickMonth: (m: MonthRef) => void;
  onYearBalance: () => void;
}

export const MINI_ROWS = 6;

function MiniMonth({ y, m, today, marks, theme, onPress }: {
  y: number; m: number; today: Props['today']; marks: Props['marks']; theme: Theme; onPress: () => void;
}) {
  const days = new Date(y, m, 0).getDate();
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7; // lunedì = 0
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length < MINI_ROWS * 7) cells.push(null);
  const isNowMonth = today.y === y && today.m === m;
  const ym = `${y}-${String(m).padStart(2, '0')}`;

  return (
    <Pressable onPress={onPress} style={styles.mini}>
      <Text style={[styles.miniTitle, { color: isNowMonth ? theme.orange : theme.text }]}>{shortMonthName(m)}</Text>
      <View style={styles.miniGrid}>
        {cells.map((d, i) => {
          const isToday = isNowMonth && d === today.d;
          const mark = d ? marks.get(`${ym}-${String(d).padStart(2, '0')}`) : undefined;
          return (
            <View key={i} style={styles.miniCell}>
              {d !== null && (
                <>
                  <View style={[styles.miniDayWrap, isToday && { backgroundColor: theme.orange }]}>
                    <Text style={[styles.miniDay, { color: isToday ? '#fff' : theme.text }]}>{d}</Text>
                  </View>
                  <View style={[styles.miniDot, mark && { backgroundColor: mark === 'fixed' ? theme.accent : theme.orange }]} />
                </>
              )}
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

export const YearGrid = memo(function YearGrid({ year, today, marks, theme, onPickMonth, onYearBalance }: Props) {
  return (
    <View style={styles.year}>
      <View style={styles.yearHead}>
        <Text style={[styles.yearTitle, { color: year === today.y ? theme.orange : theme.text }]}>{year}</Text>
        <Pressable onPress={onYearBalance} hitSlop={8}>
          <Text style={[styles.yearLink, { color: theme.orange }]}>Bilancio di fine anno ›</Text>
        </Pressable>
      </View>
      <View style={styles.months}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
          <MiniMonth key={m} y={year} m={m} today={today} marks={marks} theme={theme} onPress={() => onPickMonth({ y: year, m })} />
        ))}
      </View>
    </View>
  );
});

/** Altezza fissa di un anno (per scorrere direttamente all'anno giusto). */
export const YEAR_BLOCK_HEIGHT = 56 + 4 * (22 + MINI_ROWS * 15 + 14);

const styles = StyleSheet.create({
  year: { height: YEAR_BLOCK_HEIGHT, paddingHorizontal: 12 },
  yearHead: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  yearTitle: { fontSize: 30, fontWeight: '800' },
  yearLink: { fontSize: 15, fontWeight: '600' },
  months: { flexDirection: 'row', flexWrap: 'wrap' },
  mini: { width: '33.33%', height: 22 + MINI_ROWS * 15 + 14, paddingHorizontal: 4 },
  miniTitle: { fontSize: 14, fontWeight: '700', textTransform: 'capitalize', height: 22 },
  miniGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  miniCell: { width: `${100 / 7}%`, height: 15, alignItems: 'center' },
  miniDayWrap: { width: 13, height: 12, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  miniDay: { fontSize: 8, fontVariant: ['tabular-nums'] },
  miniDot: { width: 3, height: 3, borderRadius: 1.5, marginTop: 0 },
});
