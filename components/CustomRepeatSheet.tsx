// "Personalizza…" del ↻: "Ogni [N] [giorni | settimane | mesi]" con le rotelle, come la ripetizione personalizzata di Calendario.
import { Picker } from '@react-native-picker/picker';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Unit } from '../lib/recurring';
import type { Theme } from '../lib/theme';

interface Props {
  /** null = chiuso; altrimenti la frequenza da cui partire. */
  start: { unit: Unit; every: number } | null;
  theme: Theme;
  onSave: (unit: Unit, every: number) => void;
  onClose: () => void;
}

const MAX: Record<Unit, number> = { day: 60, week: 12, month: 24 };

export function CustomRepeatSheet({ start, theme, onSave, onClose }: Props) {
  const [unit, setUnit] = useState<Unit>('month');
  const [every, setEvery] = useState(2);
  useEffect(() => {
    if (!start) return;
    setUnit(start.unit);
    setEvery(Math.min(Math.max(start.every, 1), MAX[start.unit]));
  }, [start]);

  const item = { color: theme.text, fontSize: 21 };
  return (
    <Modal visible={start !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.screen}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <Text style={[styles.title, { color: theme.text }]}>Ogni quanto si ripete?</Text>
          <View style={styles.row}>
            <Text style={[styles.ogni, { color: theme.text }]}>Ogni</Text>
            <Picker selectedValue={every} onValueChange={(v) => setEvery(Number(v))} style={styles.num} itemStyle={item}>
              {Array.from({ length: MAX[unit] }, (_, i) => i + 1).map((n) => (
                <Picker.Item key={n} label={String(n)} value={n} />
              ))}
            </Picker>
            <Picker
              selectedValue={unit}
              onValueChange={(v) => {
                const u = v as Unit;
                setUnit(u);
                setEvery((e) => Math.min(e, MAX[u]));
              }}
              style={styles.unit}
              itemStyle={item}
            >
              <Picker.Item label={every === 1 ? 'giorno' : 'giorni'} value="day" />
              <Picker.Item label={every === 1 ? 'settimana' : 'settimane'} value="week" />
              <Picker.Item label={every === 1 ? 'mese' : 'mesi'} value="month" />
            </Picker>
          </View>
          <View style={styles.buttons}>
            <Pressable onPress={onClose} hitSlop={10} style={styles.btn}>
              <Text style={[styles.btnText, { color: theme.secondary }]}>Annulla</Text>
            </Pressable>
            <Pressable onPress={() => onSave(unit, every)} hitSlop={10} style={[styles.btn, { backgroundColor: theme.orange }]}>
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
  title: { fontSize: 22, fontWeight: '700', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center' },
  ogni: { fontSize: 21, marginRight: 4 },
  num: { width: 90 },
  unit: { flex: 1 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  btnText: { fontSize: 17, fontWeight: '600' },
});
