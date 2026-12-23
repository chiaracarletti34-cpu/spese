// Prima apertura, come nelle app Apple: una schermata sola, poi non torna più.
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WELCOME } from '../lib/guide';
import type { Theme } from '../lib/theme';

export function Welcome({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.bg }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.title, { color: theme.text }]}>Benvenuti in Spicci</Text>
          {WELCOME.map((w) => (
            <View key={w.title} style={styles.item}>
              <Text style={[styles.name, { color: theme.text }]}>{w.title}</Text>
              {w.example && <Text style={[styles.example, { color: theme.orange }]}>{w.example}</Text>}
              {w.text && <Text style={[styles.text, { color: theme.secondary }]}>{w.text}</Text>}
            </View>
          ))}
          <Text style={[styles.text, { color: theme.secondary }]}>
            Il resto è in “Come funziona”: tocca il nome del mese, è in fondo al calendario.
          </Text>
        </ScrollView>
        <Pressable onPress={onClose} style={({ pressed }) => [styles.btn, { backgroundColor: theme.orange }, pressed && { opacity: 0.6 }]}>
          <Text style={styles.btnText}>Continua</Text>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 32 },
  title: { fontSize: 32, fontWeight: '800', textAlign: 'center', marginBottom: 36 },
  item: { marginBottom: 24 },
  name: { fontSize: 17, fontWeight: '600' },
  example: { fontSize: 17, marginTop: 3 },
  text: { fontSize: 15, lineHeight: 21, marginTop: 3 },
  btn: { marginHorizontal: 24, marginBottom: 16, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '600' },
});
