// Menu dell'avviso come quello di Calendario: una lista che compare vicino alla campanella, con la spunta.
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Theme } from '../lib/theme';

export interface MenuItem { label: string; checked?: boolean; onPress: () => void; separatorBefore?: boolean; faint?: boolean; /** Titoletto sopra la voce. */ heading?: string }

interface Props {
  visible: boolean;
  /** Altezza (pageY) della campanella toccata: il menu si apre lì vicino. */
  anchorY: number;
  title?: string;
  items: MenuItem[];
  theme: Theme;
  onClose: () => void;
}

const ROW = 50;

export function AlertMenu({ visible, anchorY, title, items, theme, onClose }: Props) {
  const { height } = useWindowDimensions();
  const menuH = Math.min(items.length * ROW + (title ? 36 : 0) + items.filter((i) => i.heading).length * 36 + 12, height * 0.7);
  // sotto la campanella se c'è spazio, altrimenti sopra
  const top = anchorY + 20 + menuH < height - 40 ? anchorY + 20 : Math.max(60, anchorY - menuH - 10);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.menu, { top, maxHeight: height * 0.7, backgroundColor: theme.card, shadowColor: '#000' }]}>
        {title && <Text style={[styles.title, { color: theme.secondary }]} numberOfLines={2}>{title}</Text>}
        <ScrollView bounces={false}>
          {items.map((it, i) => (
            <View key={i}>
              {it.separatorBefore && <View style={[styles.sep, { backgroundColor: theme.separator }]} />}
              {it.heading && <Text style={[styles.title, { color: theme.secondary }]} numberOfLines={2}>{it.heading}</Text>}
              <Pressable
                onPress={() => {
                  onClose();
                  setTimeout(it.onPress, 300); // dopo la chiusura del menu (serve per la richiesta dell'ora)
                }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.separator }]}
              >
                <Text style={[styles.check, { color: theme.text }]}>{it.checked ? '✓' : ''}</Text>
                <Text style={[styles.label, { color: it.faint ? theme.secondary : theme.text }]} numberOfLines={1}>{it.label}</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.12)' },
  menu: {
    position: 'absolute', right: 16, width: 260, borderRadius: 22, paddingVertical: 6, overflow: 'hidden',
    shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  title: { fontSize: 13, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', height: ROW, paddingHorizontal: 14 },
  check: { width: 26, fontSize: 17, fontWeight: '600' },
  label: { flex: 1, fontSize: 17 },
  sep: { height: 6, opacity: 0.6 },
});
