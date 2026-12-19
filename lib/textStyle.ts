// Stile del testo di una riga, come nella barra sopra la tastiera di Note.
// Salvato come lettere: b = grassetto, i = corsivo, u = sottolineato, s = barrato.
import type { TextStyle } from 'react-native';

export type StyleKey = 'b' | 'i' | 'u' | 's';
const ORDER: StyleKey[] = ['b', 'i', 'u', 's'];

export const hasStyle = (style: string | undefined, k: StyleKey) => (style ?? '').includes(k);

/** Accende/spegne una voce; restituisce sempre le lettere in ordine fisso ("bis"). */
export function toggleStyle(style: string | undefined, k: StyleKey): string {
  const on = new Set((style ?? '').split('').filter((c): c is StyleKey => ORDER.includes(c as StyleKey)));
  if (on.has(k)) on.delete(k);
  else on.add(k);
  return ORDER.filter((c) => on.has(c)).join('');
}

/** Stile React Native per il testo. baseWeight = peso normale del tema. */
export function textStyleFor(style: string | undefined, baseWeight: TextStyle['fontWeight']): TextStyle {
  const u = hasStyle(style, 'u');
  const s = hasStyle(style, 's');
  return {
    fontWeight: hasStyle(style, 'b') ? '700' : baseWeight,
    fontStyle: hasStyle(style, 'i') ? 'italic' : 'normal',
    textDecorationLine: u && s ? 'underline line-through' : u ? 'underline' : s ? 'line-through' : 'none',
  };
}
