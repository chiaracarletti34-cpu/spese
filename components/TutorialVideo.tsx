// Il video che mostra come funziona l'app: parte da solo; "Fine" o trascinarlo in basso (iPhone) lo chiude. Sta dentro l'app, va anche senza internet.
import { useVideoPlayer, VideoView } from 'expo-video';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Theme } from '../lib/theme';

export function TutorialVideo({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const player = useVideoPlayer(require('../assets/tutorial.mp4'), (p) => {
    // Il video è muto: la musica che sto ascoltando continua
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
    p.play();
  });
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.close}>
            <Text style={[styles.closeText, { color: theme.orange }]}>Fine</Text>
          </Pressable>
          <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  close: { alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 10 },
  closeText: { fontSize: 16, fontWeight: '700' },
  video: { flex: 1 },
});
