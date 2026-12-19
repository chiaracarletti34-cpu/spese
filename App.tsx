import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initDb } from './db';
import NoteScreen from './app/NoteScreen';

initDb();

export default function App() {
  return (
    <SafeAreaProvider>
      <NoteScreen />
    </SafeAreaProvider>
  );
}
