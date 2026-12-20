// Mini calendario per scegliere il giorno di una spesa: dalla campanella (solo giorni da domani in poi,
// l'avviso serve per le spese che devono ancora arrivare) o dal ↻ (anche giorni passati: l'affitto il 5).
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MiniMonth } from './MiniMonth';
import type { Theme } from '../lib/theme';

interface Props {
  visible: boolean;
  /** Oggi, YYYY-MM-DD. */
  today: string;
  theme: Theme;
  onPick: (iso: string) => void;
  onClose: () => void;
  /** Domanda in alto. */
  title?: string;
  /** Anche i giorni già passati (con ‹ verso i mesi prima). */
  allowPast?: boolean;
  /** Giorno da cui partire (mese mostrato e giorno evidenziato), YYYY-MM-DD. */
  start?: string;
  /** Se c'è, sotto il calendario una riga per scrivere la data ("19.01.26"). */
  onTyped?: (text: string) => void;
}

export function DayPicker({ visible, today, theme, onPick, onClose, title, allowPast, start, onTyped }: Props) {
  const [typed, setTyped] = useState('');
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.card }]}>
        <Text style={[styles.title, { color: theme.secondary }]}>{title ?? 'Che giorno è la spesa?'}</Text>
        <MiniMonth today={today} value={start} allowPast={allowPast} theme={theme} onPick={onPick} />
        {onTyped && (
          <TextInput
            style={[styles.typed, { color: theme.text, borderBottomColor: theme.separator }]}
            value={typed}
            onChangeText={setTyped}
            placeholder="oppure scrivi la data, es. 19.01.26"
            placeholderTextColor={theme.faint}
            keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
            returnKeyType="done"
            onSubmitEditing={() => {
              const t = typed.trim();
              setTyped('');
              if (t) onTyped(t);
            }}
          />
        )}
        <Pressable onPress={onClose} style={styles.cancel}>
          <Text style={[styles.cancelText, { color: theme.accent }]}>Annulla</Text>
        </Pressable>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  typed: { fontSize: 16, paddingVertical: 10, marginTop: 6, borderBottomWidth: StyleSheet.hairlineWidth, textAlign: 'center' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 34 },
  title: { fontSize: 13, textAlign: 'center' },
  cancel: { alignItems: 'center', marginTop: 10 },
  cancelText: { fontSize: 17, fontWeight: '600' },
});
