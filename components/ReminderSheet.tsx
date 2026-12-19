// "Promemoria": quando arrivano le notifiche di previste e fisse. Si apre toccando la campanella di una riga.
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { daysLabel, REMINDER_DAYS, type ReminderConfig } from '../lib/reminder';
import type { Theme } from '../lib/theme';

interface Props {
  visible: boolean;
  config: ReminderConfig;
  theme: Theme;
  onSave: (c: ReminderConfig) => void;
  onClose: () => void;
}

export function ReminderSheet({ visible, config, theme, onSave, onClose }: Props) {
  const [days, setDays] = useState<number[]>(config.days);
  const [hour, setHour] = useState(config.hour);
  useEffect(() => {
    if (visible) {
      setDays(config.days);
      setHour(config.hour);
    }
  }, [visible, config]);

  const toggle = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: theme.bg }]}>
          <Text style={[styles.title, { color: theme.text }]}>Promemoria</Text>
          <Text style={[styles.help, { color: theme.secondary }]}>
            Quando vuoi la notifica per le spese previste e le fisse. Vale per tutte.
          </Text>

          <View style={[styles.box, { backgroundColor: theme.card }]}>
            {REMINDER_DAYS.map((d, i) => {
              const on = days.includes(d);
              return (
                <Pressable
                  key={d}
                  onPress={() => toggle(d)}
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}
                >
                  <Text style={[styles.rowText, { color: theme.text }]}>{daysLabel(d)}</Text>
                  <View style={[styles.check, { borderColor: on ? theme.orange : theme.faint }, on && { backgroundColor: theme.orange }]}>
                    {on && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.box, styles.hourBox, { backgroundColor: theme.card }]}>
            <Text style={[styles.rowText, { color: theme.text }]}>Alle ore</Text>
            <View style={styles.stepper}>
              <Pressable onPress={() => setHour((h) => (h + 23) % 24)} hitSlop={8} style={[styles.step, { backgroundColor: theme.bg }]}>
                <Text style={[styles.stepText, { color: theme.text }]}>−</Text>
              </Pressable>
              <Text style={[styles.hour, { color: theme.text }]}>{String(hour).padStart(2, '0')}:00</Text>
              <Pressable onPress={() => setHour((h) => (h + 1) % 24)} hitSlop={8} style={[styles.step, { backgroundColor: theme.bg }]}>
                <Text style={[styles.stepText, { color: theme.text }]}>+</Text>
              </Pressable>
            </View>
          </View>
          {days.length === 0 && (
            <Text style={[styles.warn, { color: theme.danger }]}>Nessun giorno scelto: non arriverà nessuna notifica.</Text>
          )}

          <View style={styles.buttons}>
            <Pressable onPress={onClose} hitSlop={10} style={styles.btn}>
              <Text style={[styles.btnText, { color: theme.secondary }]}>Annulla</Text>
            </Pressable>
            <Pressable onPress={() => onSave({ days, hour })} hitSlop={10} style={[styles.btn, { backgroundColor: theme.orange }]}>
              <Text style={[styles.btnText, styles.white]}>Salva</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 22, paddingBottom: 34 },
  title: { fontSize: 22, fontWeight: '700' },
  help: { fontSize: 14, lineHeight: 19, marginTop: 6 },
  box: { borderRadius: 14, marginTop: 16, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
  rowText: { fontSize: 16 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#fff', fontSize: 14, fontWeight: '800' },
  hourBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '600', marginTop: -2 },
  hour: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 56, textAlign: 'center' },
  warn: { fontSize: 13, marginTop: 10 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 20 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  btnText: { fontSize: 17, fontWeight: '600' },
  white: { color: '#fff' },
});
