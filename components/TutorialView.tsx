// "Tutorial", in fondo al calendario: tocco su una lezione = riparte nella nota.
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Theme } from '../lib/theme';
import { LESSONS } from '../lib/tour';

export function TutorialView({ theme, onBack, onPick }: { theme: Theme; onBack: () => void; onPick: (lesson: number) => void }) {
  return (
    <View style={styles.flex}>
      <Pressable onPress={onBack} hitSlop={10} style={styles.back}>
        <Text style={[styles.backText, { color: theme.orange }]}>‹ Calendario</Text>
      </Pressable>
      <Text style={[styles.title, { color: theme.text }]}>Tutorial</Text>
      <ScrollView>
        {LESSONS.map((l, i) => (
          <Pressable key={l.title} onPress={() => onPick(i)} style={({ pressed }) => [styles.row, { borderBottomColor: theme.separator }, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.name, { color: theme.text }]}>{l.title}</Text>
            <Text style={[styles.sub, { color: theme.secondary }]}>{l.sub}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { paddingHorizontal: 16, paddingVertical: 6, alignSelf: 'flex-start' },
  backText: { fontSize: 16 },
  title: { fontSize: 26, fontWeight: '700', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 4 },
  row: { justifyContent: 'center', minHeight: 60, marginHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 17 },
  sub: { fontSize: 13, marginTop: 2 },
});
