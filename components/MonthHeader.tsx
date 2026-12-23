// Intestazione: mese (tocco = calendario), totali (tocco = dettaglio), conto facoltativo (tocco = modifica).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatEuro } from '../lib/format';
import type { BalanceValue } from '../lib/balance';
import type { Totals } from '../lib/totals';
import type { Theme } from '../lib/theme';
import { useSwipeMonth } from '../lib/useSwipeMonth';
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
  /** Frecce annulla e ripeti: si vedono solo se c'è qualcosa da annullare o ripetere. */
  onUndo?: () => void;
  onRedo?: () => void;
  /** Campanella: pagina Notifiche. */
  onBell?: () => void;
  /** Totale mensile delle spese fisse (null = nessuna spesa fissa). */
  /** Esiste almeno una spesa fissa (anche se in questo mese non tocca). */
  hasFixed: boolean;
}

export function MonthHeader(p: Props) {
  const { totals: t, theme } = p;
  // scorro in cima verso sinistra = mese dopo, verso destra = mese prima
  const swipe = useSwipeMonth(p.onPrev, p.onNext);

  // In alto: Speso, Da spendere, Totale (tocco = le righe); sotto il saldo totale a fine mese (tocco = saldo conto).
  const pre = (has: boolean, v: number) => (has && v ? '≈ ' : '');

  return (
    <View style={styles.wrap} {...swipe}>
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
        {/* le frecce restano attaccate al mese: lo spazio libero va tra la › e "Seleziona" */}
        <View style={styles.spacer} />
        {p.onBell && (
          <Pressable onPress={p.onBell} hitSlop={10} style={styles.bellBtn}>
            <Bell color={theme.orange} />
          </Pressable>
        )}
        {p.onUndo && (
          <Pressable onPress={p.onUndo} hitSlop={8} accessibilityLabel="Annulla l'ultima modifica">
            <Text style={[styles.undo, { color: theme.secondary }]}>↶</Text>
          </Pressable>
        )}
        {p.onRedo && (
          <Pressable onPress={p.onRedo} hitSlop={8} accessibilityLabel="Ripeti la modifica">
            <Text style={[styles.undo, { color: theme.secondary }]}>↷</Text>
          </Pressable>
        )}
        <Pressable onPress={p.onSelect} hitSlop={10}>
          <Text style={[styles.select, { color: theme.orange }]}>Seleziona</Text>
        </Pressable>
      </View>
      {/* Speso (già fatte, comprese le fisse già passate) · Previste · Fisse (tutte quelle del mese) · Saldo totale a fine mese.
          Tocco sui primi tre = le righe; tocco sul saldo = saldo conto (quanto ho e da quando, pallini per le voci). */}
      <View style={styles.stats}>
        {[
          { label: 'Speso', value: t.spent, kind: 'spent' as DetailKind, color: theme.secondary, est: t.spentHasEstimate },
          { label: 'Previste', value: t.planned, kind: 'planned' as DetailKind, color: theme.orange, est: t.plannedHasEstimate },
          { label: 'Fisse', value: t.fixed, kind: 'fixed' as DetailKind, color: theme.accent, est: false },
        ].map((st) => (
          <Pressable key={st.label} onPress={() => p.onDetail(st.kind)} hitSlop={6} style={styles.stat}>
            <Text style={[styles.statLabel, { color: theme.secondary }]}>{st.label}</Text>
            <Text style={[styles.statValue, { color: st.value ? st.color : theme.faint }]} numberOfLines={1} adjustsFontSizeToFit>
              {pre(st.est, st.value)}{formatEuro(st.value)}
            </Text>
          </Pressable>
        ))}
        <Pressable onPress={p.onAccountPress} hitSlop={6} style={[styles.stat, styles.right]}>
          <Text style={[styles.statLabel, { color: theme.secondary }]}>Saldo totale</Text>
          {p.hasAccount && p.balanceEnd ? (
            <Text style={[styles.statValue, { color: p.balanceEnd.value < 0 ? theme.danger : theme.green }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatEuro(p.balanceEnd.value)}
            </Text>
          ) : (
            <Text style={[styles.statValue, { color: theme.accent }]}>Aggiungi</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -6, marginBottom: 4 },
  titlePress: { flexShrink: 1 },
  spacer: { flex: 1 },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: 0.3 },
  arrow: { fontSize: 24, paddingHorizontal: 6, marginTop: 2 },
  bellBtn: { paddingHorizontal: 8, paddingVertical: 4, marginRight: 14, transform: [{ scale: 1.25 }] },
  undo: { fontSize: 22, paddingHorizontal: 6 },
  select: { fontSize: 14, fontWeight: '500', marginLeft: 4 },
  stats: { flexDirection: 'row', marginTop: 8, gap: 10 },
  stats2: { marginTop: 8 },
  statValue2: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: 1 },
  stat: { flex: 1 },
  right: { alignItems: 'flex-end' },
  statLabel: { fontSize: 12 },
  statValue: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 1 },
  info: { fontSize: 15, fontVariant: ['tabular-nums'] },
  strong: { fontWeight: '600' },
  saldoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  addSaldo: { fontSize: 16, fontWeight: '500' },
  listBtn: { alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 6 },
  listText: { fontSize: 14, fontWeight: '600' },
});
