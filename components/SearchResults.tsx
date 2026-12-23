// Risultati della ricerca nel calendario: tutte le note, mese per mese, dal più recente. Tocco = vado a quella riga.
import { SectionList, Pressable, StyleSheet, Text } from 'react-native';
import type { Line } from '../db';
import { formatLineAmount, formatShortDate, monthName } from '../lib/format';
import { stripMarks } from '../lib/rich';
import type { searchLines } from '../lib/search';
import type { Theme } from '../lib/theme';

interface Props {
  results: ReturnType<typeof searchLines<Line>>;
  theme: Theme;
  onPick: (l: Line) => void;
}

const title = (ym: string) => {
  const name = monthName(Number(ym.slice(5)));
  return `${name[0].toUpperCase()}${name.slice(1)} ${ym.slice(0, 4)}`;
};

export function SearchResults({ results, theme, onPick }: Props) {
  return (
    <SectionList
      sections={results}
      keyExtractor={(l) => String(l.id)}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      stickySectionHeadersEnabled={false}
      ListEmptyComponent={<Text style={[styles.empty, { color: theme.secondary }]}>Nessun risultato</Text>}
      renderSectionHeader={({ section }) => <Text style={[styles.month, { color: theme.text }]}>{title(section.ym)}</Text>}
      renderItem={({ item: l }) => (
        <Pressable onPress={() => onPick(l)} style={[styles.row, { borderBottomColor: theme.separator }]}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{l.description || stripMarks(l.raw)}</Text>
          <Text style={[styles.date, { color: theme.secondary }]}>{formatShortDate(l.date)}</Text>
          {l.amountCents !== null && (
            <Text style={[styles.amount, { color: l.kind === 'income' ? theme.green : theme.text }]}>
              {formatLineAmount(l.kind, l.amountCents, l.isEstimate, l.rangeCents)}
            </Text>
          )}
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 16, textAlign: 'center', marginTop: 40 },
  month: { fontSize: 15, fontWeight: '700', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, fontSize: 17 },
  date: { fontSize: 13 },
  amount: { fontSize: 17, fontVariant: ['tabular-nums'] },
});
