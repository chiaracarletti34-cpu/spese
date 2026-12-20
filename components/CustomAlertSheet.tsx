// "Personalizza…" della campanella: giorno dal mini calendario e ora dalla rotella, come in Calendario.
import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import type { Theme } from '../lib/theme';
import { MiniMonth } from './MiniMonth';

interface Props {
  /** null = chiuso. date YYYY-MM-DD, time HH:MM: quelli già scelti (o la data della spesa). */
  start: { date: string; time: string } | null;
  today: string;
  theme: Theme;
  onSave: (date: string, time: string) => void;
  onClose: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function CustomAlertSheet({ start, today, theme, onSave, onClose }: Props) {
  const scheme = useColorScheme();
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    if (!start) return;
    setDate(start.date < today ? today : start.date);
    const [h, m] = start.time.split(':').map(Number);
    const t = new Date();
    t.setHours(h, m, 0, 0);
    setTime(t);
  }, [start, today]);

  return (
    <Modal visible={start !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.screen}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <Text style={[styles.title, { color: theme.text }]}>Quando vuoi l'avviso?</Text>
          <MiniMonth today={today} value={date} theme={theme} onPick={setDate} />
          <DateTimePicker
            value={time}
            mode="time"
            display="spinner"
            locale="it-IT"
            is24Hour
            minuteInterval={5}
            themeVariant={scheme === 'dark' ? 'dark' : 'light'}
            onChange={(_, d) => d && setTime(d)}
            style={styles.wheel}
          />
          <View style={styles.buttons}>
            <Pressable onPress={onClose} hitSlop={10} style={styles.btn}>
              <Text style={[styles.btnText, { color: theme.secondary }]}>Annulla</Text>
            </Pressable>
            <Pressable
              onPress={() => onSave(date, `${pad(time.getHours())}:${pad(time.getMinutes())}`)}
              hitSlop={10}
              style={[styles.btn, { backgroundColor: theme.orange }]}
            >
              <Text style={[styles.btnText, { color: '#fff' }]}>Salva</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 22, paddingBottom: 34 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 8 },
  wheel: { height: 180, alignSelf: 'stretch' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  btnText: { fontSize: 17, fontWeight: '600' },
});
