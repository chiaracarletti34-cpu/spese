// Foglio che sale dal basso toccando Speso, Da pagare o Totale: le spese divise in Spese, Previste e Fisse.
// Nel Totale, in cima, anche il saldo sul conto e quanto resterà a fine mese.
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatEuro, formatShortDate } from '../lib/format';
import type { BreakdownGroup } from '../lib/breakdown';

interface Props {
  /** null = foglio chiuso. */
  title: string | null;
  total: number;
  groups: BreakdownGroup[];
  onClose: () => void;
  /** Solo per il Totale. atEnd null = non si calcola (saldo mai scritto o mese passato). */
  balance?: { value: number | null; atEnd: number | null; onEdit: () => void };
  colors: { bg: string; text: string; dim: string; line: string; accent: string };
}

export default function DetailSheet({ title, total, groups, onClose, colors, balance }: Props) {
  return (
    <Modal visible={title !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
        <View style={styles.bar}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fine">
            <Text style={[styles.done, { color: colors.accent }]}>Fine</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={[styles.label, { color: colors.dim }]}>{title}</Text>
          <Text style={[styles.total, { color: colors.text }]}>{formatEuro(total)}</Text>
          {balance && (
            <View style={styles.balance}>
              <Pressable
                style={[styles.item, styles.balanceRow, { borderColor: colors.line }]}
                onPress={balance.onEdit}
                accessibilityRole="button"
              >
                <Text style={[styles.desc, { color: colors.text }]}>Saldo sul conto</Text>
                <Text style={[styles.amount, { color: balance.value === null ? colors.accent : colors.text }]}>
                  {balance.value === null ? 'Aggiungi' : formatEuro(balance.value)}
                </Text>
              </Pressable>
              {balance.atEnd !== null && (
                <View style={[styles.item, { borderBottomColor: colors.line }]}>
                  <Text style={[styles.desc, { color: colors.dim }]}>A fine mese</Text>
                  <Text style={[styles.amount, { color: colors.dim }]}>{formatEuro(balance.atEnd)}</Text>
                </View>
              )}
            </View>
          )}
          {groups.length === 0 && <Text style={[styles.empty, { color: colors.dim }]}>Nessuna spesa</Text>}
          {groups.map((g) => (
            <View key={g.title} style={styles.group}>
              <View style={[styles.groupHead, { borderBottomColor: colors.line }]}>
                <Text style={[styles.groupTitle, { color: colors.dim }]}>{g.title.toUpperCase()}</Text>
                <Text style={[styles.groupTitle, { color: colors.dim }]}>{formatEuro(g.total)}</Text>
              </View>
              {g.items.map((it, i) => (
                <View key={i} style={[styles.item, { borderBottomColor: colors.line }]}>
                  <Text style={[styles.desc, { color: it.planned ? colors.dim : colors.text }]} numberOfLines={1}>
                    {it.description}
                  </Text>
                  <Text style={[styles.date, { color: colors.dim }]}>{formatShortDate(it.date)}</Text>
                  <Text style={[styles.amount, { color: it.planned ? colors.dim : colors.text }]}>
                    {formatEuro(it.cents)}
                  </Text>
                  {it.fixed && <Text style={[styles.repeat, { color: colors.dim }]}>↻</Text>}
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 16 },
  done: { fontSize: 17, fontWeight: '600' },
  body: { paddingHorizontal: 20, paddingBottom: 40 },
  label: { fontSize: 15, marginTop: 8 },
  total: { fontSize: 30, fontWeight: '700', marginTop: 2, marginBottom: 12 },
  empty: { fontSize: 17, marginTop: 20 },
  group: { marginTop: 18 },
  groupHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  groupTitle: { fontSize: 13 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  desc: { flex: 1, fontSize: 17 },
  date: { fontSize: 13, paddingHorizontal: 10, fontVariant: ['tabular-nums'] },
  amount: { fontSize: 17, fontVariant: ['tabular-nums'] },
  repeat: { fontSize: 15, paddingLeft: 6 },
  balance: { marginTop: 4 },
  balanceRow: { borderTopWidth: StyleSheet.hairlineWidth },
});
