// Una riga della pagina: testo libero, in grigio se la spesa è prevista, ↻ se è fissa.
import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

interface Props {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  text: string;
  color: string;
  onChangeText: (text: string) => void;
  /** Invio: nuova riga sotto. */
  onSubmit: () => void;
  /** Cancella su una riga vuota: la riga sparisce e si torna a quella sopra. */
  onBackspaceEmpty: () => void;
  /** Finito di scrivere (tocco altrove, Invio, cambio riga). */
  onEndEdit: () => void;
  /** Spesa fissa: ↻ a destra. */
  fixed: boolean;
  /** Tocco sul ↻: menu della ripetizione. */
  onRepeatPress: () => void;
  dim: string;
  /** Data breve ("05/12") a destra; null = niente (note senza importo). */
  date: string | null;
}

export default function LineRow({ ref, text, color, onChangeText, onSubmit, onBackspaceEmpty, onEndEdit, fixed, onRepeatPress, dim, date }: Props) {
  return (
    <View style={styles.row}>
      <TextInput
        ref={ref}
        value={text}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onEndEditing={onEndEdit}
        submitBehavior="submit"
        onKeyPress={(e) => {
          if (e.nativeEvent.key === 'Backspace' && text === '') onBackspaceEmpty();
        }}
        style={[styles.input, { color }]}
        autoCorrect={false}
        returnKeyType="default"
      />
      {date && <Text style={[styles.date, { color: dim }]}>{date}</Text>}
      {fixed && (
        <Pressable onPress={onRepeatPress} hitSlop={10} accessibilityLabel="Ripeti">
          <Text style={[styles.repeat, { color: dim }]}>↻</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, fontSize: 17, lineHeight: 22, paddingVertical: 6 },
  repeat: { fontSize: 17, paddingLeft: 8 },
  date: { fontSize: 13, paddingLeft: 8, fontVariant: ['tabular-nums'] },
});
