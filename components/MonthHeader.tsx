// Intestazione: mese (tocco = calendario), totali (tocco = dettaglio), conto facoltativo (tocco = modifica).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatEuro } from '../lib/format';
import type { BalanceValue } from '../lib/balance';
import type { Totals } from '../lib/totals';
import type { Theme } from '../lib/theme';
import type { DetailKind } from './DetailSheet';
import { Bell } from './LineRow';

export type MonthPosition = 'past' | 'current' | 'future';

interface Props {
  title: string;
  totals: Totals;
  position: MonthPosition;
  hasAccount: boolean;
  /** Saldo di oggi (sempre, qualunque mese sto guardando). */
  balanceToday: BalanceValue | null;
  balanceEnd: BalanceValue | null;
  theme: Theme;
  onPrev: () => void;
  onNext: () => void;
  onTitlePress: () => void;
  onDetail: (kind: DetailKind) => void;
  onAccountPress: () => void;
  /** "Seleziona": entra nella selezione di più righe. */
  onSelect: () => void;
  /** Campanella: pagina Notifiche. */
  onBell?: () => void;
  /** Totale mensile delle spese fisse (null = nessuna spesa fissa). */
  /** Esiste almeno una spesa fissa (anche se in questo mese non tocca). */
  hasFixed: boolean;
}

const approx = (has: boolean) => (has ? '≈ ' : '');

export function MonthHeader(p: Props) {
  const { totals: t, theme } = p;

  // In alto solo: Speso (ed Entrate se ci sono) a sinistra, Fisse a destra, sotto il saldo conto.
  // Ogni voce si tocca per vedere le righe; il saldo si tocca per la previsione a fine mese.
  const pre = (has: boolean, v: number) => (has && v ? '≈ ' : '');

  const monthValue = p.position === 'current' ? p.balanceToday : p.balanceEnd;
  const value = monthValue ?? p.balanceToday;
  // Saldo conto (oggi) a sinistra, saldo netto (a fine mese) a destra.
  const saldo = p.hasAccount && value ? (
    <View style={[styles.stats, styles.stats2]}>
      <Pressable onPress={p.onAccountPress} hitSlop={6} style={styles.stat}>
        <Text style={[styles.statLabel, { color: theme.secondary }]}>Saldo conto</Text>
        <Text style={[styles.statValue2, { color: value.value < 0 ? theme.danger : theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
          {p.position === 'future' ? '≈ ' : ''}{formatEuro(value.value)}
        </Text>
      </Pressable>
      <View style={styles.stat} />
      {p.balanceEnd && (p.position !== 'past' || p.balanceEnd.value !== value.value) && (
        // A destra: quanto resterà a fine mese, tolte fisse e previste
        <Pressable onPress={p.onAccountPress} hitSlop={6} style={[styles.stat, styles.right]}>
          <Text style={[styles.statLabel, { color: theme.secondary }]}>Saldo netto</Text>
          <Text style={[styles.statValue2, { color: p.balanceEnd.value < 0 ? theme.danger : theme.green }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatEuro(p.balanceEnd.value)}
          </Text>
        </Pressable>
      )}
    </View>
  ) : (
    <Text style={[styles.saldo, { color: theme.faint }]} onPress={p.onAccountPress} suppressHighlighting>
      + saldo conto
    </Text>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.titleRow}>
        <Pressable onPress={p.onPrev} hitSlop={16}>
          <Text style={[styles.arrow, { color: theme.faint }]}>‹</Text>
        </Pressable>
        <Pressable onPress={p.onTitlePress} style={styles.titlePress} hitSlop={8}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>{p.title}</Text>
        </Pressable>
        <Pressable onPress={p.onNext} hitSlop={16}>
          <Text style={[styles.arrow, { color: theme.faint }]}>›</Text>
        </Pressable>
        {p.onBell && (
          <Pressable onPress={p.onBell} hitSlop={10} style={styles.bellBtn}>
            <Bell color={theme.orange} />
          </Pressable>
        )}
        <Pressable onPress={p.onSelect} hitSlop={10}>
          <Text style={[styles.select, { color: theme.orange }]}>Seleziona</Text>
        </Pressable>
      </View>
      {/* Tre gruppi che non si sovrappongono: Speso (già fatte, non fisse) + Previste + Fisse (tutte quelle del mese). */}
      <View style={styles.stats}>
        {[
          { label: 'Speso', value: t.spent - (t.fixed - t.fixedDue), kind: 'spent' as DetailKind, color: theme.text, est: t.spentHasEstimate },
          { label: 'Previste', value: t.planned, kind: 'planned' as DetailKind, color: theme.orange, est: t.plannedHasEstimate },
          // Fisse a destra, allineate come il saldo netto sotto
          { label: '↻ Fisse', value: t.fixed, kind: 'fixed' as DetailKind, color: theme.accent, est: false },
        ].map((st, i) => (
          <Pressable key={st.label} onPress={() => p.onDetail(st.kind)} hitSlop={6} style={[styles.stat, i === 2 && styles.right]}>
            <Text style={[styles.statLabel, { color: theme.secondary }]}>{st.label}</Text>
            <Text style={[styles.statValue, { color: st.value ? st.color : theme.faint }]} numberOfLines={1} adjustsFontSizeToFit>
              {pre(st.est, st.value)}{formatEuro(st.value)}
            </Text>
          </Pressable>
        ))}
      </View>
      {saldo}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -6, marginBottom: 4 },
  titlePress: { flex: 1 },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: 0.3 },
  arrow: { fontSize: 24, paddingHorizontal: 6, marginTop: 2 },
  bellBtn: { paddingHorizontal: 8, paddingVertical: 4, marginRight: 14, transform: [{ scale: 1.25 }] },
  select: { fontSize: 14, fontWeight: '500', marginLeft: 4 },
  stats: { flexDirection: 'row', marginTop: 8, gap: 14 },
  stats2: { marginTop: 8 },
  statValue2: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: 1 },
  stat: { flex: 1 },
  right: { alignItems: 'flex-end' },
  statLabel: { fontSize: 12 },
  statValue: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 1 },
  info: { fontSize: 15, fontVariant: ['tabular-nums'] },
  strong: { fontWeight: '600' },
  saldo: { fontSize: 18, marginTop: 14, fontVariant: ['tabular-nums'] },
  listBtn: { alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 6 },
  listText: { fontSize: 14, fontWeight: '600' },
});
