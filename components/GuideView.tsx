// "Come funziona": tutte le funzioni dell'app, con gli esempi da scrivere.
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GUIDE } from '../lib/guide';
import type { Theme } from '../lib/theme';

export function GuideView({ theme, onBack }: { theme: Theme; onBack: () => void }) {
  return (
    <View style={styles.flex}>
      <Pressable onPress={onBack} hitSlop={10} style={styles.back}>
        <Text style={[styles.backText, { color: theme.orange }]}>‹ Calendario</Text>
      </Pressable>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.text }]}>Come funziona</Text>
        {GUIDE.map((s) => (
          <View key={s.title}>
            <Text style={[styles.section, { color: theme.secondary }]}>{s.title.toUpperCase()}</Text>
            {s.items.filter((it) => !it.ios || Platform.OS === 'ios').map((it) => (
              <View key={it.title} style={[styles.item, { borderBottomColor: theme.separator }]}>
                <Text style={[styles.name, { color: theme.text }]}>{it.title}</Text>
                <Text style={[styles.text, { color: theme.secondary }]}>{it.text}</Text>
                {it.examples && <Text style={[styles.example, { color: theme.orange }]}>{it.examples.join('\n')}</Text>}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { paddingHorizontal: 16, paddingVertical: 6, alignSelf: 'flex-start' },
  backText: { fontSize: 16 },
  content: { paddingHorizontal: 20, paddingBottom: 48 },
  title: { fontSize: 26, fontWeight: '700', paddingTop: 6 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginTop: 24 },
  item: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 17 },
  text: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  example: { fontSize: 15, lineHeight: 21, marginTop: 4 },
});
