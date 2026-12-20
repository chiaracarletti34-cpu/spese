// Mini calendario per scegliere il giorno di una spesa: dalla campanella (solo giorni da domani in poi,
// l'avviso serve per le spese che devono ancora arrivare) o dal ↻ (anche giorni passati: l'affitto il 5).
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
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
}

export function DayPicker({ visible, today, theme, onPick, onClose, title, allowPast, start }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.card }]}>
        <Text style={[styles.title, { color: theme.secondary }]}>{title ?? 'Che giorno è la spesa?'}</Text>
        <MiniMonth today={today} value={start} allowPast={allowPast} theme={theme} onPick={onPick} />
        <Pressable onPress={onClose} style={styles.cancel}>
          <Text style={[styles.cancelText, { color: theme.accent }]}>Annulla</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 34 },
  title: { fontSize: 13, textAlign: 'center' },
  cancel: { alignItems: 'center', marginTop: 10 },
  cancelText: { fontSize: 17, fontWeight: '600' },
});
