// Mini calendario per scegliere il giorno di una spesa (dalla campanella di una riga senza data).
// Solo i giorni da domani in poi: l'avviso serve per le spese che devono ancora arrivare.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { monthName } from '../lib/format';
import type { Theme } from '../lib/theme';

interface Props {
  visible: boolean;
  /** Oggi, YYYY-MM-DD. */
  today: string;
  theme: Theme;
  onPick: (iso: string) => void;
  onClose: () => void;
}

const WEEK = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const pad = (n: number) => String(n).padStart(2, '0');

export function DayPicker({ visible, today, theme, onPick, onClose }: Props) {
  const [ty, tm] = today.split('-').map(Number);
  const [view, setView] = useState({ y: ty, m: tm });
  const shift = (n: number) =>
    setView((v) => {
      const i = v.y * 12 + v.m - 1 + n;
      return { y: Math.floor(i / 12), m: (i % 12) + 1 };
    });
  const days = new Date(view.y, view.m, 0).getDate();
  const lead = (new Date(view.y, view.m - 1, 1).getDay() + 6) % 7; // lunedì = prima colonna
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const isCurrent = view.y === ty && view.m === tm;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.card }]}>
        <Text style={[styles.title, { color: theme.secondary }]}>Che giorno è la spesa?</Text>
        <View style={styles.head}>
          <Pressable onPress={() => shift(-1)} disabled={isCurrent} hitSlop={12}>
            <Text style={[styles.arrow, { color: isCurrent ? theme.faint : theme.accent }]}>‹</Text>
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
            const ok = iso > today;
            return (
              <Pressable key={iso} style={styles.cell} disabled={!ok} onPress={() => onPick(iso)}>
                <Text style={[styles.day, { color: ok ? theme.text : theme.faint }]}>{d}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={onClose} style={styles.cancel}>
          <Text style={[styles.cancelText, { color: theme.accent }]}>Annulla</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 34 },
  title: { fontSize: 13, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 10, paddingHorizontal: 8 },
  arrow: { fontSize: 28, fontWeight: '300', paddingHorizontal: 8 },
  month: { fontSize: 17, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 42, alignItems: 'center', justifyContent: 'center' },
  week: { height: 24, fontSize: 12, textAlign: 'center' },
  day: { fontSize: 17 },
  cancel: { alignItems: 'center', marginTop: 10 },
  cancelText: { fontSize: 17, fontWeight: '600' },
});
