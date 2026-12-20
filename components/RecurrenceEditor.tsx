// Pannellino della spesa fissa: cosa e quanto, giorno (mini calendario) e ogni quanto si ripete.
// Si apre toccando la data blu di una fissa.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { REPEAT_OPTIONS, isStandardRepeat, type Unit } from '../lib/recurring';
import type { Theme } from '../lib/theme';
import { MiniMonth } from './MiniMonth';

const pad = (n: number) => String(n).padStart(2, '0');
/** "Ogni 4 mesi", "Ogni 3 settimane"… per una frequenza fuori dalle scelte fisse. */
const customLabel = (unit: Unit, every: number) =>
  unit === 'day' ? `Ogni ${every} giorni` : unit === 'week' ? `Ogni ${every} settimane` : every % 12 === 0 ? `Ogni ${every / 12} anni` : `Ogni ${every} mesi`;

interface Props {
  title?: string;
  initialText: string;
  initialDay: number;
  initialEvery: number;
  initialUnit?: Unit;
  /** Data della riga (YYYY-MM-DD): mese mostrato nel calendario e giorno evidenziato. */
  initialDate: string;
  today: string;
  theme: Theme;
  /** day = giorno del mese (0 = senza data); date = giorno scelto nel calendario. */
  onSave: (text: string, day: number, every: number, unit: Unit, date: string) => void;
  /** Personalizza…: chiede ogni quanti mesi o settimane. */
  onAskCustom?: (done: (unit: Unit, every: number) => void) => void;
  onCancel: () => void;
  /** Solo per una spesa già fissa: smette di ripetersi. */
  onStop?: () => void;
  /** Solo per una spesa già fissa: torna una riga normale (resta questo mese, spariscono i futuri). */
  onUnrepeat?: () => void;
}

export function RecurrenceEditor(props: Props) {
  const { title, initialText, initialDay, initialEvery, theme, onSave, onCancel, onStop, onUnrepeat } = props;
  const [text, setText] = useState(initialText);
  const [day, setDay] = useState(initialDay);
  const [date, setDate] = useState(
    initialDay > 0 ? `${props.initialDate.slice(0, 8)}${pad(Math.min(initialDay, 31))}` : props.initialDate,
  );
  const [every, setEvery] = useState(initialEvery);
  const [unit, setUnit] = useState<Unit>(props.initialUnit ?? 'month');
  const custom = !isStandardRepeat(unit, every);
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
        Che giorno{day === 0 ? ' — senza data: la cambi quando la sai' : day >= 29 && unit === 'month' ? ' (nei mesi più corti: l\'ultimo giorno)' : ''}
      </Text>
      <MiniMonth
        today={props.today}
        value={day === 0 ? null : date}
        allowPast
        theme={theme}
        onPick={(iso) => {
          setDate(iso);
          setDay(Number(iso.slice(8, 10)));
        }}
      />
      <Pressable onPress={() => setDay(0)} hitSlop={8}>
        <Text style={[styles.noDate, { color: day === 0 ? theme.accent : theme.secondary }]}>
          {day === 0 ? '✓ ' : ''}Senza data
        </Text>
      </Pressable>

      <Text style={[styles.label, { color: theme.secondary }]}>Si ripete</Text>
      <View style={styles.chips}>
        {REPEAT_OPTIONS.map((f) => {
          const on = f.every === every && f.unit === unit;
          return (
            <Pressable
              key={f.label}
              onPress={() => {
                setEvery(f.every);
                setUnit(f.unit);
              }}
              style={[styles.chip, { borderColor: on ? theme.accent : theme.separator }, on && { backgroundColor: theme.accent }]}
            >
              <Text style={[styles.chipText, { color: on ? '#fff' : theme.text }]}>{f.label.toLowerCase()}</Text>
            </Pressable>
          );
        })}
        {props.onAskCustom && (
          <Pressable
            onPress={() =>
              props.onAskCustom?.((u, n) => {
                setUnit(u);
                setEvery(n);
              })
            }
            style={[styles.chip, { borderColor: custom ? theme.accent : theme.separator }, custom && { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.chipText, { color: custom ? '#fff' : theme.text }]}>
              {custom ? customLabel(unit, every).toLowerCase() : 'personalizza…'}
            </Text>
          </Pressable>
        )}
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
          onPress={() => ok && onSave(text.trim(), day, every, unit, date)}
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
  noDate: { fontSize: 14, marginTop: 2, marginLeft: 4 },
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
