// Freccia "annulla" come in Note (curva che torna indietro), disegnata con le View: evita una libreria di icone.
// Girata allo specchio è "ripeti".
import { StyleSheet, View } from 'react-native';

export function UndoArrow({ color, redo }: { color: string; redo?: boolean }) {
  return (
    <View style={[styles.box, redo && styles.mirror]}>
      <View style={[styles.shaft, { backgroundColor: color }]} />
      <View style={[styles.turn, { borderColor: color }]} />
      <View style={[styles.head, { borderColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 22, height: 20 },
  mirror: { transform: [{ scaleX: -1 }] },
  shaft: { position: 'absolute', left: 3, top: 6, width: 11, height: 2, borderRadius: 1 },
  turn: {
    position: 'absolute', left: 11, top: 6, width: 10, height: 12, borderWidth: 2, borderLeftWidth: 0,
    borderTopRightRadius: 6, borderBottomRightRadius: 6,
  },
  head: { position: 'absolute', left: 3, top: 3, width: 8, height: 8, borderLeftWidth: 2, borderBottomWidth: 2, transform: [{ rotate: '45deg' }] },
});
