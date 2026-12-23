// Titolo di una categoria ("#spesa"): tocco = scelgo il colore. Se è prevista, tocco sulla data = la cambio.
// Senza voci sotto si elimina come le righe: swipe a sinistra.
import { useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { formatEuro, formatShortDate } from '../lib/format';
import { TAG_COLORS, tagLabel } from '../lib/tags';
import type { Theme } from '../lib/theme';

interface Props {
  tag: string;
  total: number;
  approx: boolean;
  color: string;
  theme: Theme;
  onPickColor: (color: string) => void;
  /** Data della categoria prevista ("#regali il 28"); null = nessuna. */
  date: string | null;
  onOpenDate: () => void;
  /** Solo se non ha voci: swipe a sinistra per toglierla. */
  onDelete?: () => void;
}

export function GroupHeader({ tag, total, approx, color, theme, onPickColor, date, onOpenDate, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  // Il PanResponder è creato una volta sola: le props aggiornate passano da qui.
  const latest = useRef({ onDelete, width });
  latest.current = { onDelete, width };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => !!latest.current.onDelete && g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, g.dx)),
      onPanResponderRelease: (_, g) => {
        const w = latest.current.width;
        if (g.dx < -w * 0.35 || g.vx < -0.8) {
          Animated.timing(x, { toValue: -w, duration: 160, useNativeDriver: true }).start(() => {
            latest.current.onDelete?.();
            x.setValue(0);
          });
        } else Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
    }),
  ).current;

  return (
    <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.head}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[styles.title, { color }]}>{tagLabel(tag)}</Text>
        {date && (
          <Pressable onPress={onOpenDate} hitSlop={10}>
            <Text style={[styles.date, { color: theme.orange }]}>{formatShortDate(date)}</Text>
          </Pressable>
        )}
        <View style={styles.space} />
        <Text style={[styles.total, { color: theme.secondary }]}>
          {approx ? '≈ ' : ''}{formatEuro(total)}
        </Text>
      </Pressable>
      {open && (
        <View style={styles.palette}>
          {TAG_COLORS.map((c) => (
            <Pressable
              key={c}
              hitSlop={4}
              onPress={() => {
                onPickColor(c);
                setOpen(false);
              }}
              style={[styles.swatch, { backgroundColor: c }, c === color && { borderColor: theme.text, borderWidth: 2.5 }]}
            />
          ))}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4, gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  date: { fontSize: 13 },
  space: { flex: 1 },
  total: { fontSize: 15, fontVariant: ['tabular-nums'] },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
});
