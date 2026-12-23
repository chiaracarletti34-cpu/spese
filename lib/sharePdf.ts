// Dalla pagina al PDF, e poi il menu di condivisione del telefono.
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const A4 = { width: 595, height: 842 };

/** name = nome del file che vede chi lo riceve, senza ".pdf". */
export async function sharePdf(html: string, name: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, ...A4, margins: { top: 45, right: 40, bottom: 45, left: 40 } });
  const named = new File(Paths.cache, `${name}.pdf`);
  if (named.exists) named.delete();
  await new File(uri).move(named);
  await Sharing.shareAsync(named.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: name });
}
