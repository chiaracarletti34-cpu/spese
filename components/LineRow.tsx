// Una riga della pagina: testo libero, in grigio se la spesa è prevista, ↻ se è fissa.
import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';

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
  /** Modalità selezione: niente tastiera, la riga si seleziona col tocco. */
  selecting: boolean;
  /** Colore di sfondo se selezionata; null = non selezionata. */
  highlight: string | null;
  onLayout: (e: LayoutChangeEvent) => void;
}

export default function LineRow({ ref, text, color, onChangeText, onSubmit, onBackspaceEmpty, onEndEdit, fixed, onRepeatPress, dim, date, selecting, highlight, onLayout }: Props) {
  return (
    <View style={[styles.row, highlight !== null && { backgroundColor: highlight }]} onLayout={onLayout}>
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
        editable={!selecting}
        pointerEvents={selecting ? 'none' : 'auto'}
      />
      {date && <Text style={[styles.date, { color: dim }]}>{date}</Text>}
      {fixed && (
        <Pressable onPress={onRepeatPress} hitSlop={10} disabled={selecting} accessibilityLabel="Ripeti">
          <Text style={[styles.repeat, { color: dim }]}>↻</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Margini negativi: lo sfondo della selezione sborda un po' ai lati, come in Note.
  row: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  input: { flex: 1, fontSize: 17, lineHeight: 22, paddingVertical: 6 },
  repeat: { fontSize: 17, paddingLeft: 8 },
  date: { fontSize: 13, paddingLeft: 8, fontVariant: ['tabular-nums'] },
});
