// "Eliminati di recente", come in Note: le voci cancellate negli ultimi 30 giorni. Tocco = torna nel suo mese.
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { TrashItem } from '../db';
import { formatLineAmount, monthName } from '../lib/format';
import { stripMarks } from '../lib/rich';
import { tagLabel } from '../lib/tags';
import type { Theme } from '../lib/theme';

interface Props {
  items: TrashItem[];
  theme: Theme;
  onBack: () => void;
  onRestore: (t: TrashItem) => void;
}

export function TrashView({ items, theme, onBack, onRestore }: Props) {
  return (
    <View style={styles.flex}>
      <Pressable onPress={onBack} hitSlop={10} style={styles.back}>
        <Text style={[styles.backText, { color: theme.orange }]}>‹ Calendario</Text>
      </Pressable>
      <Text style={[styles.title, { color: theme.text }]}>Eliminati di recente</Text>
      <FlatList
        data={items}
        keyExtractor={(t) => String(t.line.id)}
        ListHeaderComponent={items.length ? (
          <Text style={[styles.hint, { color: theme.secondary }]}>Tocca una voce per rimetterla al suo posto. Dopo 30 giorni sparisce.</Text>
        ) : undefined}
        ListEmptyComponent={<Text style={[styles.empty, { color: theme.secondary }]}>Nessuna voce eliminata</Text>}
        renderItem={({ item: t }) => (
          <Pressable onPress={() => onRestore(t)} style={[styles.row, { borderBottomColor: theme.separator }]}>
            <View style={styles.flex}>
              <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{t.line.description || stripMarks(t.line.raw)}</Text>
              <Text style={[styles.sub, { color: theme.secondary }]}>
                {monthName(Number(t.line.date.slice(5, 7)))} {t.line.date.slice(0, 4)}{t.line.tag ? ` · ${tagLabel(t.line.tag)}` : ''} · {t.days === 1 ? '1 giorno' : `${t.days} giorni`}
              </Text>
            </View>
            {t.line.amountCents !== null && (
              <Text style={[styles.amount, { color: theme.text }]}>
                {formatLineAmount(t.line.kind, t.line.amountCents, t.line.isEstimate, t.line.rangeCents)}
              </Text>
            )}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { paddingHorizontal: 16, paddingVertical: 6, alignSelf: 'flex-start' },
  backText: { fontSize: 16 },
  title: { fontSize: 26, fontWeight: '700', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 4 },
  hint: { fontSize: 13, paddingHorizontal: 20, paddingBottom: 8 },
  empty: { fontSize: 16, textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 17 },
  sub: { fontSize: 13, marginTop: 2 },
  amount: { fontSize: 17, fontVariant: ['tabular-nums'] },
});
