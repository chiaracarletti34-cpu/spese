// Griglia di un mese per scegliere un giorno: mese con ‹ ›, giorni da lunedì, giorno scelto in blu.
// Usata dal mini calendario (campanella, ↻, saldo) e dal pannello della spesa fissa.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { monthName } from '../lib/format';
import type { Theme } from '../lib/theme';
import { useSwipeMonth } from '../lib/useSwipeMonth';

interface Props {
  /** Oggi, YYYY-MM-DD. */
  today: string;
  /** Giorno scelto (evidenziato), YYYY-MM-DD; anche il mese da cui parte. */
  value?: string | null;
  /** Anche i giorni già passati. */
  allowPast?: boolean;
  theme: Theme;
  onPick: (iso: string) => void;
}

const WEEK = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const pad = (n: number) => String(n).padStart(2, '0');

export function MiniMonth({ today, value, allowPast, theme, onPick }: Props) {
  const [ty, tm] = today.split('-').map(Number);
  const [sy, sm] = (value || today).split('-').map(Number);
  const [view, setView] = useState({ y: sy, m: sm });
  const shift = (n: number) =>
    setView((v) => {
      const i = v.y * 12 + v.m - 1 + n;
      return { y: Math.floor(i / 12), m: (i % 12) + 1 };
    });
  const days = new Date(view.y, view.m, 0).getDate();
  const lead = (new Date(view.y, view.m - 1, 1).getDay() + 6) % 7; // lunedì = prima colonna
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const noBack = !allowPast && view.y === ty && view.m === tm;
  // scorro verso sinistra = mese dopo, verso destra = mese prima
  const swipe = useSwipeMonth(() => !noBack && shift(-1), () => shift(1));

  return (
    <View {...swipe}>
      <View style={styles.head}>
        <Pressable onPress={() => shift(-1)} disabled={noBack} hitSlop={12}>
          <Text style={[styles.arrow, { color: noBack ? theme.faint : theme.accent }]}>‹</Text>
        </Pressable>
        <Text style={[styles.month, { color: theme.text }]}>
          {monthName(view.m)} {view.y}
        </Text>
        <Pressable onPress={() => shift(1)} hitSlop={12}>
          <Text style={[styles.arrow, { color: theme.accent }]}>›</Text>
        </Pressable>
      </View>
      <View style={styles.grid}>
        {WEEK.map((w, i) => (
          <Text key={`w${i}`} style={[styles.cell, styles.week, { color: theme.secondary }]}>
            {w}
          </Text>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <View key={`e${i}`} style={styles.cell} />;
          const iso = `${view.y}-${pad(view.m)}-${pad(d)}`;
          const ok = allowPast || iso > today;
          const on = iso === value;
          return (
            <Pressable key={iso} style={styles.cell} disabled={!ok} onPress={() => onPick(iso)}>
              <View style={[styles.dot, on && { backgroundColor: theme.accent }]}>
                <Text style={[styles.day, { color: on ? '#FFFFFF' : ok ? theme.text : theme.faint }]}>{d}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8, paddingHorizontal: 8 },
  arrow: { fontSize: 28, fontWeight: '300', paddingHorizontal: 8 },
  month: { fontSize: 17, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  week: { height: 22, fontSize: 12, textAlign: 'center' },
  day: { fontSize: 17 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
