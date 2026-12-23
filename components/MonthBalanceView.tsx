// Bilancio completo del mese, dal calendario: uscite, entrate, saldo, conto.
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatNumber, monthName } from '../lib/format';
import type { MonthBalanceData } from '../lib/monthBalance';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';
import { ShareButton } from './ShareButton';

export interface AccountView {
  today: number | null;      // saldo di oggi (solo mese corrente)
  end: number;               // saldo a fine mese
  worst: number;
  best: number;
  approx: boolean;
}

interface Props {
  month: MonthRef;
  data: MonthBalanceData;
  account: AccountView | null;
  theme: Theme;
  onBack: () => void;
  onOpenNote: () => void;
  /** Estratto conto del mese, da condividere. */
  statement: () => string;
}

const eur = (c: number) => `${formatNumber(Math.abs(c), true)} €`;
const round = (c: number) => `${formatNumber(Math.round(Math.abs(c) / 100) * 100, true)} €`;
const signed = (c: number) => `${c > 0 ? '+' : c < 0 ? '−' : ''}${eur(c)}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function MonthBalanceView({ month, data: d, account, theme, onBack, onOpenNote, statement }: Props) {
  const pre = d.approx ? '≈ ' : '';

  const row = (label: string, value: string, opts: { color?: string; dot?: string; sub?: string; strong?: boolean } = {}) => (
    <View style={styles.row}>
      <View style={styles.rowLeft}>
        {opts.dot && <View style={[styles.dot, { backgroundColor: opts.dot }]} />}
        <View>
          <Text style={[styles.rowLabel, { color: theme.text }, opts.strong && styles.strong]}>{label}</Text>
          {opts.sub && <Text style={[styles.rowSub, { color: theme.secondary }]}>{opts.sub}</Text>}
        </View>
      </View>
      <Text style={[styles.rowValue, { color: opts.color ?? theme.text }, opts.strong && styles.strongValue]}>{value}</Text>
    </View>
  );
  const sep = <View style={[styles.sep, { backgroundColor: theme.separator }]} />;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable onPress={onBack} hitSlop={12} style={styles.back}>
        <Text style={[styles.backText, { color: theme.orange }]}>‹ {cap(monthName(month.m))}</Text>
      </Pressable>
      <Text style={[styles.title, { color: theme.text }]}>Bilancio di {monthName(month.m)}</Text>

      {/* In evidenza: quanto esce, quanto entra, cosa resta */}
      <View style={styles.cards}>
        {[
          { label: 'Uscite', value: `${pre}${round(d.out)}`, color: theme.text },
          { label: 'Entrate', value: round(d.inc), color: theme.green },
          { label: d.net >= 0 ? 'Avanzo' : 'Disavanzo', value: `${pre}${round(d.net)}`, color: d.net >= 0 ? theme.green : theme.danger },
        ].map((c) => (
          <View key={c.label} style={[styles.card, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardLabel, { color: theme.secondary }]}>{c.label}</Text>
            <Text style={[styles.cardValue, { color: c.color }]} numberOfLines={1} adjustsFontSizeToFit>{c.value}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.section, { color: theme.secondary }]}>USCITE</Text>
      <View style={[styles.box, { backgroundColor: theme.card }]}>
        {row('Speso', eur(d.spent), { dot: theme.secondary })}
        {sep}
        {row('Previste', eur(d.planned), {
          dot: theme.orange,
          sub: d.plannedLo !== d.planned ? `al meglio ${eur(d.plannedLo)}` : undefined,
        })}
        {sep}
        {row('Fisse', eur(d.fixedTotal), {
          dot: theme.accent,
          sub: d.fixedDue ? `da pagare ${eur(d.fixedDue)}, il resto è già in Speso` : d.fixedTotal ? 'già in Speso' : undefined,
        })}
        {sep}
        {row('Totale uscite', `${pre}${eur(d.out)}`, { strong: true })}
      </View>

      <Text style={[styles.section, { color: theme.secondary }]}>ENTRATE</Text>
      <View style={[styles.box, { backgroundColor: theme.card }]}>
        {row('Ricevute', eur(d.income), { dot: theme.green })}
        {sep}
        {row('Previste', eur(d.incomePlanned), { dot: theme.green })}
        {sep}
        {row('Totale entrate', eur(d.inc), { strong: true, color: d.inc ? theme.green : theme.text })}
      </View>

      <Text style={[styles.section, { color: theme.secondary }]}>SALDO</Text>
      <View style={[styles.box, { backgroundColor: theme.card }]}>
        {row('Saldo del mese', `${pre}${signed(d.net)}`, { strong: true, color: d.net < 0 ? theme.danger : d.net > 0 ? theme.green : theme.text })}
        {account && account.today !== null && (
          <>
            {sep}
            {row('Conto oggi', signed(account.today).replace('+', ''))}
          </>
        )}
        {account && (
          <>
            {sep}
            {row('Conto a fine mese', `${account.approx ? '≈ ' : ''}${signed(account.end).replace('+', '')}`, {
              color: account.end < 0 ? theme.danger : theme.text,
              sub: account.worst !== account.best ? `tra ${eur(account.worst)} e ${eur(account.best)}` : undefined,
            })}
          </>
        )}
      </View>

      {(d.approx || d.excluded > 0) && (
        <Text style={[styles.note, { color: theme.secondary }]}>
          {d.approx ? '≈ ci sono importi stimati. ' : ''}
          {d.excluded === 1 ? '1 riga non contata.' : d.excluded > 1 ? `${d.excluded} righe non contate.` : ''}
        </Text>
      )}

      <Pressable onPress={onOpenNote} style={({ pressed }) => [styles.noteBtn, { backgroundColor: theme.card }, pressed && { opacity: 0.6 }]}>
        <Text style={[styles.noteBtnText, { color: theme.orange }]}>Apri la nota del mese</Text>
      </Pressable>
      <ShareButton theme={theme} name={`Spicci ${monthName(month.m)} ${month.y}`} html={statement} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 48 },
  back: { alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { fontSize: 17 },
  title: { fontSize: 30, fontWeight: '800', marginTop: 6, marginBottom: 14 },
  cards: { flexDirection: 'row', gap: 8 },
  card: { flex: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 12 },
  cardLabel: { fontSize: 13 },
  cardValue: { fontSize: 19, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginTop: 22, marginBottom: 7, marginLeft: 4 },
  box: { borderRadius: 16, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, gap: 10 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  rowLabel: { fontSize: 16 },
  rowSub: { fontSize: 12, marginTop: 1 },
  rowValue: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  strong: { fontWeight: '700' },
  strongValue: { fontSize: 17, fontWeight: '800' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sep: { height: StyleSheet.hairlineWidth },
  note: { fontSize: 13, marginTop: 14, marginHorizontal: 4, lineHeight: 18 },
  noteBtn: { alignSelf: 'center', marginTop: 20, borderRadius: 22, paddingHorizontal: 22, paddingVertical: 11 },
  noteBtnText: { fontSize: 16, fontWeight: '600' },
});
