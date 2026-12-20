// Pannello che si apre dalla ↻ accanto a una riga: rende la riga fissa, o cambia la sua ricorrenza.
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { RecurrenceEditor } from './RecurrenceEditor';
import type { Theme } from '../lib/theme';
import type { Unit } from '../lib/recurring';

export interface RepeatTarget {
  title: string;
  text: string;
  day: number;
  every: number;
  unit: Unit;
  /** Data della riga: mese mostrato nel calendario. */
  date: string;
  canStop: boolean;
}

interface Props {
  target: RepeatTarget | null;
  theme: Theme;
  onSave: (text: string, day: number, every: number, unit: Unit, date: string) => void;
  onAskCustom: (done: (unit: Unit, every: number) => void) => void;
  today: string;
  onStop: () => void;
  onUnrepeat: () => void;
  onClose: () => void;
}

export function RepeatSheet({ target, theme, onSave, onAskCustom, today, onStop, onUnrepeat, onClose }: Props) {
  return (
    <Modal visible={target !== null} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={[styles.content, { backgroundColor: theme.bg }]}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {target && (
            <RecurrenceEditor
              key={`${target.text}-${target.day}-${target.every}`}
              title={target.title}
              initialText={target.text}
              initialDay={target.day}
              initialEvery={target.every}
              initialUnit={target.unit}
              initialDate={target.date}
              today={today}
              onAskCustom={onAskCustom}
              theme={theme}
              onSave={onSave}
              onCancel={onClose}
              onStop={target.canStop ? onStop : undefined}
              onUnrepeat={target.canStop ? onUnrepeat : undefined}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { flexGrow: 0, maxHeight: '90%' },
  content: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 12, paddingBottom: 34 },
});
