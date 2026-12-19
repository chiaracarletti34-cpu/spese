// Una riga della pagina: testo libero, in grigio se la spesa è prevista.
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput } from 'react-native';

interface Props {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  text: string;
  color: string;
  onChangeText: (text: string) => void;
  /** Invio: nuova riga sotto. */
  onSubmit: () => void;
  /** Cancella su una riga vuota: la riga sparisce e si torna a quella sopra. */
  onBackspaceEmpty: () => void;
}

export default function LineRow({ ref, text, color, onChangeText, onSubmit, onBackspaceEmpty }: Props) {
  return (
    <TextInput
      ref={ref}
      value={text}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmit}
      submitBehavior="submit"
      onKeyPress={(e) => {
        if (e.nativeEvent.key === 'Backspace' && text === '') onBackspaceEmpty();
      }}
      style={[styles.input, { color }]}
      autoCorrect={false}
      returnKeyType="default"
    />
  );
}

const styles = StyleSheet.create({
  input: { fontSize: 17, lineHeight: 22, paddingVertical: 6 },
});
