// La pagina del mese. Per ora solo il titolo con ‹ ›.
import { useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MonthHeader from '../components/MonthHeader';
import { addMonths, monthOf } from '../lib/months';

export default function MonthScreen() {
  const dark = useColorScheme() === 'dark';
  const colors = dark
    ? { bg: '#000000', text: '#FFFFFF', dim: '#8E8E93' }
    : { bg: '#FFFFFF', text: '#000000', dim: '#8E8E93' };
  const [month, setMonth] = useState(() => monthOf(new Date()));

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={styles.page}>
        <MonthHeader
          month={month}
          color={colors.text}
          dim={colors.dim}
          onPrev={() => setMonth((v) => addMonths(v, -1))}
          onNext={() => setMonth((v) => addMonths(v, 1))}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: 20, paddingTop: 8 },
});
