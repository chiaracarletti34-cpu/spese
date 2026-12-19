// Menu che sale dal basso toccando il ↻: come si ripete la spesa fissa, con ✓ sulla scelta attuale.
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { REPEAT_CHOICES, choiceIndex, ruleLabel, type RepeatRule } from '../lib/repeat';

export type RepeatPick = { kind: 'rule'; rule: RepeatRule } | { kind: 'custom' } | { kind: 'none' } | { kind: 'stop' };

interface Props {
  /** null = chiuso. active = false: già fermata (nessun ✓). */
  current: (RepeatRule & { active: boolean }) | null;
  onPick: (p: RepeatPick) => void;
  onClose: () => void;
  colors: { bg: string; text: string; dim: string; line: string; accent: string };
}

const RED = '#FF3B30';

export default function RepeatMenu({ current, onPick, onClose, colors }: Props) {
  const sel = current && current.active ? choiceIndex(current) : -2;
  const rows: { label: string; check: boolean; color: string; pick: RepeatPick }[] = [
    { label: 'Non si ripete', check: false, color: colors.text, pick: { kind: 'none' } },
    ...REPEAT_CHOICES.map((c, i) => ({ label: c.label, check: sel === i, color: colors.text, pick: { kind: 'rule' as const, rule: c.rule } })),
    {
      label: current && current.active && sel === -1 ? `Personalizza… (${ruleLabel(current).toLowerCase()})` : 'Personalizza…',
      check: sel === -1,
      color: colors.text,
      pick: { kind: 'custom' },
    },
    { label: 'Ferma', check: false, color: RED, pick: { kind: 'stop' } },
  ];
  return (
    <Modal visible={current !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Chiudi" />
      <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
        <Text style={[styles.title, { color: colors.dim }]}>Ripeti</Text>
        {rows.map((r) => (
          <Pressable
            key={r.label}
            style={[styles.row, { borderTopColor: colors.line }]}
            onPress={() => onPick(r.pick)}
            accessibilityRole="button"
          >
            <Text style={[styles.label, { color: r.color }]}>{r.label}</Text>
            {r.check && <Text style={[styles.check, { color: colors.accent }]}>✓</Text>}
          </Pressable>
        ))}
        <Pressable style={[styles.row, styles.cancel, { borderTopColor: colors.line }]} onPress={onClose}>
          <Text style={[styles.label, styles.cancelText, { color: colors.accent }]}>Annulla</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 34 },
  title: { fontSize: 13, textAlign: 'center', marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { fontSize: 17 },
  check: { fontSize: 17, fontWeight: '600' },
  cancel: { justifyContent: 'center', marginTop: 6 },
  cancelText: { fontWeight: '600' },
});
