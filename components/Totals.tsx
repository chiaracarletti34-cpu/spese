// I tre numeri in alto: Speso, Da pagare, Totale.
import { StyleSheet, Text, View } from 'react-native';
import { formatEuro } from '../lib/format';
import type { MonthTotals } from '../lib/totals';

interface Props {
  totals: MonthTotals;
  color: string;
  dim: string;
  line: string;
}

export default function Totals({ totals, color, dim, line }: Props) {
  const cols = [
    { label: 'Speso', value: totals.spent, color },
    { label: 'Da pagare', value: totals.toPay, color: dim },
    { label: 'Totale', value: totals.total, color },
  ];
  return (
    <View style={[styles.row, { borderBottomColor: line }]}>
      {cols.map((c) => (
        <View key={c.label} style={styles.col}>
          <Text style={[styles.label, { color: dim }]}>{c.label}</Text>
          <Text style={[styles.value, { color: c.color }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatEuro(c.value)}
          </Text>
        </View>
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
