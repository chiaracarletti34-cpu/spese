// "Copia dei dati": salva tutto in un file, o rimette quello che c'era in una copia.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { backupInfo, currentCount, makeBackup, readBackup, type Backup } from '../db/backup';
import { pickBackup, shareBackup } from '../lib/backupFile';
import { todayIso } from '../lib/dates';
import { monthName } from '../lib/format';
import type { Theme } from '../lib/theme';

interface Props {
  theme: Theme;
  onBack: () => void;
  onReplace: (b: Backup) => void;
}

const voci = (n: number) => (n === 1 ? '1 voce' : `${n} voci`);
const longDate = (iso: string) => `${Number(iso.slice(8, 10))} ${monthName(Number(iso.slice(5, 7)))} ${iso.slice(0, 4)}`;

export function BackupView({ theme, onBack, onReplace }: Props) {
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await what();
    } catch {
      Alert.alert(failed, 'Riprova tra poco.');
    } finally {
      setBusy(false);
    }
  };

  const save = () => run(() => shareBackup(makeBackup(new Date()), `Spicci copia ${todayIso()}`), 'Copia non salvata');

  const putBack = () => run(async () => {
    const text = await pickBackup();
    if (text === null) return;
    const b = readBackup(text);
    if (b === null) return Alert.alert('Non è una copia di Spicci', 'Scegli il file che si chiama “Spicci copia”, seguito dalla data.');
    if (b === 'newer') return Alert.alert('Copia di una versione più nuova', 'Aggiorna Spicci su questo telefono e riprova.');
    const { day, count } = backupInfo(b);
    Alert.alert(
      'Rimettere questa copia?',
      `È del ${longDate(day)}, con ${voci(count)}. Prende il posto di tutto quello che c'è adesso nell'app (${voci(currentCount())}). Non si può annullare.`,
      [{ text: 'Annulla', style: 'cancel' }, { text: 'Rimetti', style: 'destructive', onPress: () => onReplace(b) }],
    );
  }, 'File non letto');

  const row = (title: string, sub: string, onPress: () => void) => (
    <Pressable onPress={onPress} disabled={busy} style={({ pressed }) => [styles.row, { borderBottomColor: theme.separator }, (pressed || busy) && { opacity: 0.6 }]}>
      <Text style={[styles.name, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.sub, { color: theme.secondary }]}>{sub}</Text>
    </Pressable>
  );

  return (
    <View style={styles.flex}>
      <Pressable onPress={onBack} hitSlop={10} style={styles.back}>
        <Text style={[styles.backText, { color: theme.orange }]}>‹ Calendario</Text>
      </Pressable>
      <Text style={[styles.title, { color: theme.text }]}>Copia dei dati</Text>
      {row('Salva una copia', 'Un file con tutto: spese, fisse, categorie e saldo', save)}
      {row('Rimetti una copia', 'Sostituisce quello che c\'è adesso nell\'app', putBack)}
      <Text style={[styles.hint, { color: theme.secondary }]}>Il file non ha una password: tienilo per te.</Text>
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
  hint: { fontSize: 13, paddingHorizontal: 20, paddingTop: 12 },
});
