import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MonthScreen from './app/MonthScreen';
import { initDb } from './db';

initDb();

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <MonthScreen />
    </SafeAreaProvider>
  );
}
