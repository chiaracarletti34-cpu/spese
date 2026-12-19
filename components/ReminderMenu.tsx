// Menu della campanella: quando arrivano le notifiche (giorni prima) e a che ora. Vale per tutte le spese.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { REMINDER_DAYS, daysLabel, timeLabel, type ReminderConfig } from '../lib/reminders';

interface Props {
  /** null = chiuso. */
  config: ReminderConfig | null;
  onChange: (c: ReminderConfig) => void;
  onClose: () => void;
  dark: boolean;
  colors: { bg: string; text: string; dim: string; line: string; accent: string };
}

export default function ReminderMenu({ config, onChange, onClose, dark, colors }: Props) {
  const [timeOpen, setTimeOpen] = useState(false);
  const close = () => {
    setTimeOpen(false);
    onClose();
  };
  return (
    <Modal visible={config !== null} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Chiudi" />
      {config && (
        <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
          <View style={styles.bar}>
            <Text style={[styles.title, { color: colors.text }]}>Notifiche</Text>
            <Pressable onPress={close} hitSlop={12}>
              <Text style={[styles.done, { color: colors.accent }]}>Fine</Text>
            </Pressable>
          </View>
          <Text style={[styles.section, { color: colors.dim }]}>AVVISAMI</Text>
          {REMINDER_DAYS.map((d) => (
            <Pressable
              key={d}
              style={[styles.row, { borderTopColor: colors.line }]}
              onPress={() => onChange({ ...config, days: d })}
              accessibilityRole="button"
            >
              <Text style={[styles.label, { color: colors.text }]}>{daysLabel(d)}</Text>
              {config.days === d && <Text style={[styles.check, { color: colors.accent }]}>✓</Text>}
            </Pressable>
          ))}
          <Pressable
            style={[styles.row, styles.timeRow, { borderTopColor: colors.line }]}
            onPress={() => setTimeOpen((o) => !o)}
            accessibilityRole="button"
          >
            <Text style={[styles.label, { color: colors.text }]}>Ora</Text>
            <Text style={[styles.label, { color: timeOpen ? colors.accent : colors.dim }]}>{timeLabel(config)}</Text>
          </Pressable>
          {timeOpen && (
            <DateTimePicker
              mode="time"
              display="spinner"
              locale="it-IT"
              themeVariant={dark ? 'dark' : 'light'}
              value={new Date(2000, 0, 1, config.hour, config.minute)}
              onChange={(_, d) => d && onChange({ ...config, hour: d.getHours(), minute: d.getMinutes() })}
            />
          )}
          <Text style={[styles.note, { color: colors.dim }]}>
            Per tutte le spese previste e fisse, appena le scrivi.
          </Text>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 34 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 17, fontWeight: '600' },
  done: { fontSize: 17, fontWeight: '600' },
  section: { fontSize: 13, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  timeRow: { marginTop: 18 },
  label: { fontSize: 17 },
  check: { fontSize: 17, fontWeight: '600' },
  note: { fontSize: 13, marginTop: 14 },
});
