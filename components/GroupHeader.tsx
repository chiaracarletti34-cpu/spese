// Titolo di una categoria ("#spesa"): tocco = scelgo il colore.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatEuro } from '../lib/format';
import { TAG_COLORS, tagLabel } from '../lib/tags';
import type { Theme } from '../lib/theme';

interface Props {
  tag: string;
  total: number;
  approx: boolean;
  color: string;
  theme: Theme;
  onPickColor: (color: string) => void;
}

export function GroupHeader({ tag, total, approx, color, theme, onPickColor }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <View>
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.head}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[styles.title, { color }]}>{tagLabel(tag)}</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4, gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  title: { flex: 1, fontSize: 15, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  total: { fontSize: 15, fontVariant: ['tabular-nums'] },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
});
