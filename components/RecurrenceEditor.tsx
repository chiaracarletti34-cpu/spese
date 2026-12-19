// Pannellino della spesa fissa: cosa e quanto, giorno (mini calendario 1–31) e frequenza.
// Usato sia dalla ↻ accanto a una riga sia dall'elenco "Spese fisse".
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { FREQUENCIES } from '../lib/recurring';
import type { Theme } from '../lib/theme';

interface Props {
  title?: string;
  initialText: string;
  initialDay: number;
  initialEvery: number;
  theme: Theme;
  onSave: (text: string, day: number, every: number) => void;
  onCancel: () => void;
  /** Solo per una spesa già fissa: smette di ripetersi. */
  onStop?: () => void;
  /** Solo per una spesa già fissa: torna una riga normale (resta questo mese, spariscono i futuri). */
  onUnrepeat?: () => void;
}

export function RecurrenceEditor({ title, initialText, initialDay, initialEvery, theme, onSave, onCancel, onStop, onUnrepeat }: Props) {
  const [text, setText] = useState(initialText);
  const [day, setDay] = useState(initialDay);
  const [every, setEvery] = useState(initialEvery);
  const ok = text.trim().length > 0;

  return (
    <View style={[styles.box, { backgroundColor: theme.card }]}>
      {title && <Text style={[styles.title, { color: theme.text }]}>{title}</Text>}

      <Text style={[styles.label, { color: theme.secondary }]}>Cosa e quanto</Text>
      <TextInput
        style={[styles.field, { color: theme.text, borderBottomColor: theme.separator }]}
        value={text}
        onChangeText={setText}
        autoCorrect={false}
        placeholder="es. affitto 400"
        placeholderTextColor={theme.faint}
      />

      <Text style={[styles.label, { color: theme.secondary }]}>
        Giorno del mese{day === 0 ? ' — senza data: la cambi quando la sai' : day >= 29 ? ' (nei mesi più corti: l\'ultimo giorno)' : ''}
      </Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => setDay((d) => (d <= 0 ? 31 : d - 1))} hitSlop={10} style={[styles.stepBtn, { borderColor: theme.separator }]}>
          <Text style={[styles.stepIcon, { color: theme.text }]}>−</Text>
        </Pressable>
        <Text style={[styles.stepValue, { color: theme.text }]}>{day === 0 ? 's.d.' : day}</Text>
        <Pressable onPress={() => setDay((d) => (d >= 31 ? 0 : d + 1))} hitSlop={10} style={[styles.stepBtn, { borderColor: theme.separator }]}>
          <Text style={[styles.stepIcon, { color: theme.text }]}>+</Text>
        </Pressable>
      </View>

      <Text style={[styles.label, { color: theme.secondary }]}>Si ripete</Text>
      <View style={styles.chips}>
        {FREQUENCIES.map((f) => {
          const on = f.every === every;
          return (
            <Pressable
              key={f.every}
              onPress={() => setEvery(f.every)}
              style={[styles.chip, { borderColor: on ? theme.accent : theme.separator }, on && { backgroundColor: theme.accent }]}
            >
              <Text style={[styles.chipText, { color: on ? '#fff' : theme.text }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {onUnrepeat && (
        <Pressable onPress={onUnrepeat} hitSlop={8} style={styles.unrepeat}>
          <Text style={[styles.unrepeatText, { color: theme.accent }]}>Togli ricorrenza (resta solo questa riga)</Text>
        </Pressable>
      )}

      <View style={styles.buttons}>
        {onStop && (
          <Pressable onPress={onStop} hitSlop={8}>
            <Text style={[styles.btn, { color: theme.danger }]}>Ferma</Text>
          </Pressable>
        )}
        <View style={styles.flex} />
        <Pressable onPress={onCancel} hitSlop={8}>
          <Text style={[styles.btn, { color: theme.secondary }]}>Annulla</Text>
        </Pressable>
        <Pressable
          onPress={() => ok && onSave(text.trim(), day, every)}
          hitSlop={8}
          style={[styles.save, { backgroundColor: ok ? theme.accent : theme.faint }]}
        >
          <Text style={[styles.btn, styles.saveText]}>Salva</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 14 },
  flex: { flex: 1 },
  title: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 13, marginTop: 12 },
  field: { fontSize: 17, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepIcon: { fontSize: 20, lineHeight: 22 },
  stepValue: { fontSize: 22, fontWeight: '600', minWidth: 32, textAlign: 'center', fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 14, fontWeight: '500' },
  unrepeat: { marginTop: 14 },
  unrepeatText: { fontSize: 15, fontWeight: '600' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 16 },
  btn: { fontSize: 16, fontWeight: '600' },
  save: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 },
  saveText: { color: '#fff' },
});
