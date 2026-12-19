// Colori in stile Note di iPhone, con modalità scura automatica.
import { useColorScheme } from 'react-native';
import { useBold } from './settings';

const light = {
  bg: '#FFFFFF',
  card: '#F2F2F7',
  text: '#000000',
  secondary: '#8E8E93',
  faint: '#AEAEB2',
  separator: '#E5E5EA',
  danger: '#FF3B30',
  orange: '#FF9500',
  green: '#248A3D',
  accent: '#007AFF',
  toastBg: '#1C1C1E',
  toastText: '#FFFFFF',
  highlight: 'rgba(255,149,0,0.16)',
};

export type Theme = typeof light;

const dark: Theme = {
  bg: '#000000',
  card: '#1C1C1E',
  text: '#FFFFFF',
  secondary: '#98989D',
  faint: '#636366',
  separator: '#2C2C2E',
  danger: '#FF453A',
  orange: '#FF9F0A',
  green: '#30D158',
  accent: '#0A84FF',
  toastBg: '#2C2C2E',
  toastText: '#FFFFFF',
  highlight: 'rgba(255,159,10,0.24)',
};

export type ThemeWithWeight = Theme & { weight: '400' | '600'; bold: boolean };

/** Colori (chiaro/scuro automatico) e peso del testo (normale o grassetto, a scelta). */
export function useTheme(): ThemeWithWeight {
  const scheme = useColorScheme();
  const bold = useBold();
  return { ...(scheme === 'dark' ? dark : light), weight: bold ? '600' : '400', bold };
}
