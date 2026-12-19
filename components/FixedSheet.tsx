// Spese fisse: tutte in un posto. Tocco = menu Ripeti come su Calendario (ogni mese… ogni anno, ferma).
// Il giorno e l'importo si cambiano dalla riga nella nota (tocco sulla data o sull'importo).
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RecurringRule } from '../db';
import { formatEuro, formatLineAmount } from '../lib/format';
import { REPEAT_OPTIONS, isStandardRepeat, labelOf, perMonthOf, type Unit } from '../lib/recurring';
import { tagColor } from '../lib/tags';
import { AlertMenu, type MenuItem } from './AlertMenu';
import type { Theme } from '../lib/theme';

interface Props {
  visible: boolean;
  rules: RecurringRule[];
  tagColors: Record<string, string>;
  theme: Theme;
  onClose: () => void;
  onSchedule: (rule: RecurringRule, unit: Unit, every: number) => void;
  onCustom: (rule: RecurringRule) => void;
  onStop: (rule: RecurringRule) => void;
}

export function FixedSheet({ visible, rules, tagColors, theme, onClose, onSchedule, onCustom, onStop }: Props) {
  const [menu, setMenu] = useState<{ y: number; title: string; items: MenuItem[] } | null>(null);
  const openMenu = (r: RecurringRule, y: number) =>
    setMenu({
      y,
      title: `${r.description || 'spesa'} · ${labelOf(r)}`,
      items: [
        ...REPEAT_OPTIONS.map((o) => {
          const on = r.unit === o.unit && r.every === o.every;
          return { label: o.label, checked: on, onPress: () => !on && onSchedule(r, o.unit, o.every) };
        }),
        { label: 'Personalizza…', checked: !isStandardRepeat(r.unit, r.every), onPress: () => onCustom(r) },
        { label: 'Ferma dai prossimi mesi', separatorBefore: true, faint: true, onPress: () => confirmStop(r) },
      ],
    });

  // Costo medio al mese (una spesa ogni 3 mesi pesa un terzo).
  const perMonth = rules.filter((r) => r.kind === 'expense').reduce((s, r) => s + perMonthOf(r), 0);

  const confirmStop = (r: RecurringRule) =>
    Alert.alert(`Fermare "${r.description}"?`, 'Non comparirà più nei prossimi mesi. Le righe già passate restano.', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Ferma',
        style: 'destructive',
        onPress: () => onStop(r),
      },
    ]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.bg }]} edges={['bottom']}>
        <View style={styles.bar}>
          <Text style={[styles.title, { color: theme.text }]}>Spese fisse</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={[styles.close, { color: theme.orange }]}>Fine</Text>
          </Pressable>
        </View>
        {rules.length > 0 && (
          <Text style={[styles.sub, { color: theme.secondary }]}>In media {formatEuro(Math.round(perMonth))} al mese</Text>
        )}

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {rules.map((r) => (
              <Pressable key={r.id} onPress={(e) => openMenu(r, e.nativeEvent.pageY)} style={[styles.row, { borderBottomColor: theme.separator }]}>
                <View style={styles.flex}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.icon, { color: theme.accent }]}>↻</Text>
                    {r.tag && <View style={[styles.dot, { backgroundColor: tagColor(r.tag, tagColors) }]} />}
                    <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{r.description || 'senza nome'}</Text>
                  </View>
                  <Text style={[styles.when, { color: theme.secondary }]}>{labelOf(r)}</Text>
                </View>
                <Text style={[styles.amount, { color: r.kind === 'income' ? theme.green : r.kind === 'note' ? theme.secondary : theme.text }]}>
                  {r.kind === 'note' ? 'promemoria' : formatLineAmount(r.kind, r.amountCents, r.isEstimate, r.rangeCents)}
                </Text>
              </Pressable>
          ))}
          <Text style={[styles.hint, { color: theme.faint }]}>
            {rules.length === 0 ? 'Nessuna spesa fissa. ' : 'Tocca una spesa per cambiare ogni quanto si ripete o fermarla. Giorno e importo: toccali sulla riga nella nota. '}
            Per aggiungerne una, scrivi nella nota ad esempio "affitto 400 il 5 ogni mese", "condominio 150 il 1 ogni 3 mesi"
            o "bollo 180 il 15/1 ogni anno". Puoi anche toccare una riga che hai già scritto e aggiungerci "ogni mese".
          </Text>
        </ScrollView>
        <AlertMenu visible={menu !== null} anchorY={menu?.y ?? 0} title={menu?.title} items={menu?.items ?? []} theme={theme} onClose={() => setMenu(null)} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18 },
  title: { fontSize: 28, fontWeight: '700' },
  close: { fontSize: 17, fontWeight: '600' },
  sub: { fontSize: 14, paddingHorizontal: 20, marginTop: 4, fontVariant: ['tabular-nums'] },
  content: { paddingTop: 12, paddingBottom: 40 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 56,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  icon: { fontSize: 15, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { fontSize: 17, flexShrink: 1 },
  when: { fontSize: 13, marginTop: 2 },
  amount: { fontSize: 17, fontVariant: ['tabular-nums'] },
  editorWrap: { marginHorizontal: 12, marginVertical: 8 },
  label: { fontSize: 13, marginTop: 10 },
  field: { fontSize: 17, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  day: { width: 60 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 14, fontWeight: '500' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 16 },
  btn: { fontSize: 16, fontWeight: '600' },
  save: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 },
  saveText: { color: '#fff' },
  hint: { fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingTop: 18 },
});
