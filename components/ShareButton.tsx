// "Condividi" in fondo ai bilanci: prepara l'estratto conto in PDF e apre il menu di condivisione.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { sharePdf } from '../lib/sharePdf';
import type { Theme } from '../lib/theme';
import { tourRef } from '../lib/tour';

interface Props {
  theme: Theme;
  /** Nome del file, senza ".pdf". */
  name: string;
  html: () => string;
}

export function ShareButton({ theme, name, html }: Props) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      await sharePdf(html(), name);
    } catch {
      Alert.alert('PDF non creato', 'Riprova tra poco.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable ref={tourRef('share')} onPress={share} disabled={busy} style={({ pressed }) => [styles.btn, { backgroundColor: theme.card }, (pressed || busy) && { opacity: 0.6 }]}>
      <Text style={[styles.text, { color: theme.orange }]}>Condividi</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignSelf: 'center', marginTop: 20, borderRadius: 22, paddingHorizontal: 22, paddingVertical: 11 },
  text: { fontSize: 16, fontWeight: '600' },
});
