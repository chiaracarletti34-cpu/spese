// Titolo di una categoria ("#spesa"): tocco = cambio nome (o ci scrivo una data) e colore. Tocco sulla data = calendario.
// Swipe a sinistra come sulle righe: elimina la categoria con tutte le sue voci.
import { useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { formatEuro, formatShortDate } from '../lib/format';
import { TAG_COLORS, tagLabel } from '../lib/tags';
import type { Theme } from '../lib/theme';

interface Props {
  tag: string;
  total: number;
  approx: boolean;
  color: string;
  theme: Theme;
  /** Titolo modificato: testo scritto e colore scelto (o lo stesso di prima). */
  onSave: (text: string, color: string) => void;
  onFocus: () => void;
  /** Data della categoria prevista ("#regali il 28"); null = nessuna. */
  date: string | null;
  onOpenDate: () => void;
  /** Swipe a sinistra: via il titolo e tutte le voci sotto. */
  onDelete?: () => void;
  /** Sto selezionando: tocco = scelgo (o lascio) tutta la categoria. */
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  /** Categoria chiusa: si vede solo il titolo. Freccina = chiudi o riapri (manca se sotto non c'è niente). */
  closed?: boolean;
  onToggleClosed?: () => void;
  /** Pressione lunga: trascino tutta la categoria. */
  onLongPress?: (pageY: number) => void;
}

export function GroupHeader({ tag, total, approx, color, theme, onSave, onFocus, date, onOpenDate, onDelete, selecting, selected, onToggleSelect, onLongPress, closed, onToggleClosed }: Props) {
  // Testo in modifica; null = non sto modificando
  const [draft, setDraft] = useState<string | null>(null);
  const start = `${tagLabel(tag)}${date ? ` ${formatShortDate(date)}` : ''}`;
  // Salvo una volta sola: chiudendo il campo arriva anche il blur
  const editing = useRef(false);
  const open = () => {
    editing.current = true;
    setDraft(start);
  };
  const save = (c: string) => {
    if (!editing.current) return;
    editing.current = false;
    const text = (draft ?? '').trim();
    setDraft(null);
    if (c !== color || (text && text !== start)) onSave(text || start, c);
  };
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  // Il PanResponder è creato una volta sola: le props aggiornate passano da qui.
  const canDelete = !selecting && draft === null ? onDelete : undefined;
  const latest = useRef({ onDelete: canDelete, width });
  latest.current = { onDelete: canDelete, width };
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
    <View style={[styles.wrap, { backgroundColor: theme.danger }]}>
    <Text style={styles.deleteLabel}>Elimina</Text>
    <Animated.View style={{ backgroundColor: theme.bg, transform: [{ translateX: x }] }} {...pan.panHandlers}>
      <Pressable
        onPress={selecting ? onToggleSelect : open}
        onLongPress={(e) => onLongPress?.(e.nativeEvent.pageY)}
        delayLongPress={350}
        disabled={draft !== null}
        style={styles.head}
      >
        {selecting ? (
          <View style={[styles.selCircle, { borderColor: selected ? theme.accent : theme.faint }, selected && { backgroundColor: theme.accent }]}>
            {selected && <Text style={styles.selTick}>✓</Text>}
          </View>
        ) : (
          <View style={[styles.dot, { backgroundColor: color }]} />
        )}
        {draft === null ? (
          <Text style={[styles.title, { color }]}>{tagLabel(tag)}</Text>
        ) : (
          <TextInput
            style={[styles.title, styles.input, { color }]}
            value={draft}
            onChangeText={setDraft}
            onFocus={onFocus}
            autoFocus
            autoCorrect={false}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            onBlur={() => save(color)}
          />
        )}
        {date && draft === null && (
          <Pressable onPress={onOpenDate} hitSlop={10} disabled={selecting}>
            <Text style={[styles.date, { color: theme.orange }]}>{formatShortDate(date)}</Text>
          </Pressable>
        )}
        {draft === null && onToggleClosed && (
          <Pressable onPress={onToggleClosed} hitSlop={14} style={styles.chevronBox} accessibilityLabel={closed ? 'Apri la categoria' : 'Chiudi la categoria'}>
            <View style={[styles.chevron, closed ? styles.chevronClosed : styles.chevronOpen, { borderColor: theme.faint }]} />
          </Pressable>
        )}
        {draft === null && <View style={styles.space} />}
        <Text style={[styles.total, { color: theme.secondary }]}>
          {approx ? '≈ ' : ''}{formatEuro(total)}
        </Text>
      </Pressable>
      {draft !== null && (
        <View style={styles.palette}>
          {TAG_COLORS.map((c) => (
            <Pressable
              key={c}
              hitSlop={4}
              onPress={() => save(c)}
              style={[styles.swatch, { backgroundColor: c }, c === color && { borderColor: theme.text, borderWidth: 2.5 }]}
            />
          ))}
        </View>
      )}
    </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  deleteLabel: { position: 'absolute', right: 20, color: '#fff', fontWeight: '600', fontSize: 15 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4, gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  selCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, marginRight: 2, alignItems: 'center', justifyContent: 'center' },
  selTick: { color: '#fff', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  input: { flex: 1, padding: 0 },
  date: { fontSize: 13 },
  chevronBox: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  chevron: { width: 8, height: 8, borderRightWidth: 2, borderBottomWidth: 2 },
  chevronOpen: { transform: [{ translateY: -2 }, { rotate: '45deg' }] },
  chevronClosed: { transform: [{ translateX: -2 }, { rotate: '-45deg' }] },
  space: { flex: 1 },
  total: { fontSize: 15, fontVariant: ['tabular-nums'] },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
});
