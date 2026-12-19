// Barra temporanea in basso: "Eliminata · Annulla" oppure "Salvata in gennaio".
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Theme } from '../lib/theme';

interface Props {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  theme: Theme;
}

export function Toast({ message, actionLabel, onAction, theme }: Props) {
  return (
    <View style={[styles.bar, { backgroundColor: theme.toastBg }]}>
      <Text style={[styles.msg, { color: theme.toastText }]}>{message}</Text>
      {actionLabel && onAction && (
        <Pressable onPress={onAction} hitSlop={12}>
          <Text style={[styles.action, { color: theme.orange }]}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  msg: { flex: 1, fontSize: 15 },
  action: { fontSize: 15, fontWeight: '600' },
});
