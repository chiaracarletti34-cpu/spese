// Bilancio dell'anno: totali, mese per mese e per categoria.
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getTagColors, hasBalance, listMovements, projectedFixed, yearSummary, yearTags } from '../db';
import { balanceAt } from '../lib/balance';
import { formatEuro, formatNumber, monthName } from '../lib/format';
import { tagColor, tagLabel } from '../lib/tags';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';
import { ShareButton } from './ShareButton';

interface Props {
  year: number;
  current: MonthRef;
  theme: Theme;
  onBack: () => void;
  onPickMonth: (m: MonthRef) => void;
  /** Estratto conto dell'anno, da condividere. */
  statement: () => string;
}

const round = (c: number) => `${formatNumber(Math.round(c / 100) * 100, true)} €`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function YearSummary({ year, current, theme, onBack, onPickMonth, statement }: Props) {
  // Fisse dei mesi non ancora creati: le aggiungo come previsione (stessa regola, stesso importo).
  const projected = useMemo(() => projectedFixed(`${year}-12`), [year]);
  const months = useMemo(() => {
    const ms = yearSummary(year);
    for (const pf of projected) {
      if (!pf.ym.startsWith(`${year}-`)) continue;
      const row = ms[Number(pf.ym.slice(5, 7)) - 1];
      if (pf.amountCents >= 0) row.spent += pf.amountCents;
      else row.income += -pf.amountCents;
      row.hasPlanned = true;
    }
    return ms;
  }, [year, projected]);
  const tags = useMemo(() => yearTags(year), [year]);
  const chosen = useMemo(() => getTagColors(), []);

  const spent = months.reduce((s, m) => s + m.spent, 0);
  const income = months.reduce((s, m) => s + m.income, 0);
  const net = income - spent;
  // Saldo conto previsto al 31 dicembre (solo se ho impostato il saldo): fatte + previste + fisse con la spunta.
  const endBalance = useMemo(() => {
    if (!hasBalance()) return null;
    const b = balanceAt(listMovements(), `${year}-12-31`, true);
    if (!b) return null;
    const extra = projected.reduce((a, pf) => a + pf.amountCents, 0); // fisse non ancora create, fino a dicembre
    return { ...b, value: b.value - extra, worst: b.worst - extra, best: b.best - extra, approx: b.approx || projected.length > 0 };
  }, [year, projected]);
  // Se l'anno contiene mesi futuri o previste, i totali sono una previsione.
  const forecast = year > current.y || (year === current.y && months.some((m) => m.m > current.m && (m.spent || m.income)))
    || months.some((m) => m.hasPlanned);
  const pre = forecast ? '≈ ' : '';
  const maxTag = Math.max(1, ...tags.map((t) => t.spent));

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable onPress={onBack} hitSlop={12} style={styles.back}>
        <Text style={[styles.backText, { color: theme.orange }]}>‹ Calendario</Text>
      </Pressable>
      <Text style={[styles.title, { color: theme.text }]}>Bilancio di fine anno {year}</Text>

      {endBalance && (
        <View style={[styles.endCard, { backgroundColor: theme.card }]}>
          <Text style={[styles.cardLabel, { color: theme.secondary }]}>Saldo conto al 31/12/{year}</Text>
          <Text style={[styles.endValue, { color: endBalance.value < 0 ? theme.danger : theme.text }]}>
            {endBalance.approx || year > current.y ? '≈ ' : ''}{formatEuro(endBalance.value)}
          </Text>
          {endBalance.best !== endBalance.value && (
            <Text style={[styles.note, { color: theme.secondary }]}>al meglio {formatEuro(endBalance.best)}</Text>
          )}
        </View>
      )}
      <View style={styles.cards}>
        {[
          { label: 'Entrate', value: `${pre}${round(income)}`, color: theme.green },
          { label: 'Spese', value: `${pre}${round(spent)}`, color: theme.text },
          { label: net >= 0 ? 'Risparmio' : 'Disavanzo', value: `${pre}${round(Math.abs(net))}`, color: net >= 0 ? theme.green : theme.danger },
        ].map((c) => (
          <View key={c.label} style={[styles.card, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardLabel, { color: theme.secondary }]}>{c.label}</Text>
            <Text style={[styles.cardValue, { color: c.color }]} numberOfLines={1} adjustsFontSizeToFit>{c.value}</Text>
          </View>
        ))}
      </View>
      {forecast && (
        <Text style={[styles.note, { color: theme.secondary }]}>≈ = include spese ed entrate previste, non ancora avvenute.</Text>
      )}

      <View style={[styles.tableHead, { borderBottomColor: theme.separator }]}>
        <Text style={[styles.cMonth, styles.head, { color: theme.secondary }]}>Mese</Text>
        <Text style={[styles.cNum, styles.head, { color: theme.secondary }]}>Spese</Text>
        <Text style={[styles.cNum, styles.head, { color: theme.secondary }]}>Entrate</Text>
        <Text style={[styles.cNum, styles.head, { color: theme.secondary }]}>Netto</Text>
      </View>
      {months.map((m) => {
        const empty = !m.spent && !m.income;
        const n = m.income - m.spent;
        return (
          <Pressable key={m.m} onPress={() => onPickMonth({ y: year, m: m.m })} style={styles.row}>
            <Text style={[styles.cMonth, { color: m.hasPlanned ? theme.orange : theme.text }]}>{cap(monthName(m.m))}</Text>
            <Text style={[styles.cNum, { color: theme.text }]}>{empty ? '—' : round(m.spent)}</Text>
            <Text style={[styles.cNum, { color: theme.green }]}>{empty || !m.income ? '' : round(m.income)}</Text>
            <Text style={[styles.cNum, { color: empty ? theme.faint : n >= 0 ? theme.green : theme.danger }]}>
              {empty ? '' : `${n >= 0 ? '+' : '−'}${round(Math.abs(n))}`}
            </Text>
          </Pressable>
        );
      })}

      {tags.length > 0 && spent > 0 && (
        <>
          <Text style={[styles.section, { color: theme.text }]}>Spese per categoria</Text>
          {tags.map((t) => (
            <View key={t.tag ?? '-'} style={styles.tagRow}>
              <View style={styles.tagHead}>
                <Text style={[styles.tagName, { color: t.tag ? tagColor(t.tag, chosen) : theme.secondary }]}>
                  {t.tag ? tagLabel(t.tag) : 'Senza categoria'}
                </Text>
                <Text style={[styles.tagValue, { color: theme.text }]}>
                  {formatEuro(t.spent)} · {Math.round((t.spent / spent) * 100)}%
                </Text>
              </View>
              <View style={[styles.bar, { backgroundColor: theme.card }]}>
                <View
                  style={[styles.barFill, { width: `${(t.spent / maxTag) * 100}%`, backgroundColor: t.tag ? tagColor(t.tag, chosen) : theme.faint }]}
                />
              </View>
            </View>
          ))}
        </>
      )}
      <ShareButton theme={theme} name={`Spicci ${year}`} html={statement} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  back: { paddingVertical: 6 },
  backText: { fontSize: 17 },
  title: { fontSize: 30, fontWeight: '700', marginTop: 4 },
  endCard: { borderRadius: 12, padding: 12, marginTop: 14 },
  endValue: { fontSize: 26, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  cards: { flexDirection: 'row', gap: 8, marginTop: 14 },
  card: { flex: 1, borderRadius: 12, padding: 10 },
  cardLabel: { fontSize: 13 },
  cardValue: { fontSize: 18, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  note: { fontSize: 12, marginTop: 8 },
  tableHead: { flexDirection: 'row', marginTop: 22, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', paddingVertical: 9 },
  cMonth: { flex: 1.3, fontSize: 15 },
  cNum: { flex: 1, fontSize: 15, textAlign: 'right', fontVariant: ['tabular-nums'] },
  section: { fontSize: 20, fontWeight: '600', marginTop: 26, marginBottom: 8 },
  tagRow: { marginVertical: 6 },
  tagHead: { flexDirection: 'row', justifyContent: 'space-between' },
  tagName: { fontSize: 15, fontWeight: '600' },
  tagValue: { fontSize: 15, fontVariant: ['tabular-nums'] },
  bar: { height: 6, borderRadius: 3, marginTop: 5, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
});
