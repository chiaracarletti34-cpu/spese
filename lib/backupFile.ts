// Il file della copia: salvarlo con il menu di condivisione e sceglierlo dal telefono.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** name = nome del file, senza ".json". */
export async function shareBackup(text: string, name: string): Promise<void> {
  const file = new File(Paths.cache, `${name}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: name });
}

/** Il testo del file scelto; null se ho annullato. */
export async function pickBackup(): Promise<string | null> {
  const picked = await File.pickFileAsync();
  return picked.canceled ? null : picked.result.text();
}
