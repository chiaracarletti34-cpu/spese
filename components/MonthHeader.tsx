// Titolo del mese, grande come in Note, con ‹ a sinistra e › a destra per cambiare mese.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MonthRef } from '../lib/parser';
import { monthLabel } from '../lib/months';
import Ionicons from '@expo/vector-icons/Ionicons';

interface Props {
  month: MonthRef;
  color: string;
  dim: string;
  onPrev: () => void;
  onNext: () => void;
  /** Campanella a destra: quando arrivano le notifiche. */
  onBell: () => void;
}

export default function MonthHeader({ month, color, dim, onPrev, onNext, onBell }: Props) {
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
      <View style={styles.spacer} />
      <Pressable onPress={onBell} hitSlop={12} accessibilityLabel="Notifiche">
        <Ionicons name="notifications-outline" size={22} color={dim} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: -4 },
  title: { fontSize: 30, fontWeight: '700' },
  spacer: { flex: 1 },
  arrow: { fontSize: 30, fontWeight: '300', paddingHorizontal: 4 },
});
