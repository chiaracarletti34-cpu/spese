// I tre numeri in alto: Speso, Da pagare, Totale.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatEuro } from '../lib/format';
import type { MonthTotals } from '../lib/totals';
import type { Which } from '../lib/breakdown';

interface Props {
  totals: MonthTotals;
  color: string;
  dim: string;
  line: string;
  /** Tocco su un numero: apre il dettaglio. */
  onPress: (which: Which) => void;
}

export default function Totals({ totals, color, dim, line, onPress }: Props) {
  const cols = [
    { which: 'spent' as const, label: 'Speso', value: totals.spent, color },
    { which: 'toPay' as const, label: 'Da pagare', value: totals.toPay, color: dim },
    { which: 'total' as const, label: 'Totale', value: totals.total, color },
  ];
  return (
    <View style={[styles.row, { borderBottomColor: line }]}>
      {cols.map((c) => (
        <Pressable key={c.label} style={styles.col} onPress={() => onPress(c.which)} accessibilityRole="button">
          <Text style={[styles.label, { color: dim }]}>{c.label}</Text>
          <Text style={[styles.value, { color: c.color }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatEuro(c.value)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    marginTop: 12,
    paddingBottom: 12,
    marginBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  col: { flex: 1 },
  label: { fontSize: 13 },
  value: { fontSize: 19, fontWeight: '600', marginTop: 2 },
});
