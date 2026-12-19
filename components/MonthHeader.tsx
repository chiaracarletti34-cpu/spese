// Titolo del mese, grande come in Note, con ‹ a sinistra e › a destra per cambiare mese.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MonthRef } from '../lib/parser';
import { monthLabel } from '../lib/months';

interface Props {
  month: MonthRef;
  color: string;
  dim: string;
  onPrev: () => void;
  onNext: () => void;
}

export default function MonthHeader({ month, color, dim, onPrev, onNext }: Props) {
  return (
    <View style={styles.row}>
      <Pressable onPress={onPrev} hitSlop={14} accessibilityLabel="Mese precedente">
        <Text style={[styles.arrow, { color: dim }]}>‹</Text>
      </Pressable>
      <Text style={[styles.title, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {monthLabel(month)}
      </Text>
      <Pressable onPress={onNext} hitSlop={14} accessibilityLabel="Mese successivo">
        <Text style={[styles.arrow, { color: dim }]}>›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: -4 },
  title: { fontSize: 30, fontWeight: '700' },
  arrow: { fontSize: 30, fontWeight: '300', paddingHorizontal: 4 },
});
