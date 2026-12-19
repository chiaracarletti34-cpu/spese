// Pagina "Notifiche" (campanella in alto): l'avviso automatico, uno solo per tutte le spese (quando e a che ora).
// L'avviso di una sola spesa si cambia dalla campanella sulla sua riga. Ogni modifica vale subito.
import { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  askPermission, permissionState, type PermissionState,
} from '../lib/notifications';
import type { ReminderConfig } from '../lib/reminder';
import { ALERT_OPTIONS, alertLabel } from '../lib/alerts';
import { AlertMenu, type MenuItem } from './AlertMenu';
import type { Theme } from '../lib/theme';

interface Props {
  visible: boolean;
  config: ReminderConfig;
  theme: Theme;
  onChange: (c: ReminderConfig) => void;
  onClose: () => void;
}


export function NotificationsSheet({ visible, config, theme, onChange, onClose }: Props) {
  const [menu, setMenu] = useState<{ y: number; title: string; items: MenuItem[] } | null>(null);
  const [perm, setPerm] = useState<PermissionState | null>(null);

  const refresh = useCallback(async () => {
    setPerm(await permissionState());
  }, []);
  useEffect(() => {
    if (visible) {
      refresh();
    }
  }, [visible, refresh]);

  // una sola notifica: scelgo un giorno (o nessuno)
  const pickBefore = (m: number | null) => onChange({ ...config, before: m, days: m === null ? [] : [Math.ceil(m / 1440)] });
  const before = config.before !== undefined ? config.before : config.days.length ? config.days[0] * 1440 : null;
  const setHour = (h: number) => onChange({ ...config, hour: (h + 24) % 24 });
  // dopo una modifica le notifiche si riprogrammano: ricarico l'elenco
  useEffect(() => {
    if (visible) {
      const t = setTimeout(refresh, 600);
      return () => clearTimeout(t);
    }
  }, [config, visible, refresh]);

  const section = (title: string) => <Text style={[styles.section, { color: theme.secondary }]}>{title}</Text>;
  const sep = (i: number) => i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.bg }]} edges={['bottom']}>
        <View style={styles.bar}>
          <Text style={[styles.title, { color: theme.text }]}>Avviso automatico</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={[styles.done, { color: theme.orange }]}>Fine</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {/* Permesso: compare solo se le notifiche non sono attive */}
          {perm !== null && perm !== 'granted' && (
            <View style={[styles.box, styles.warnBox, { backgroundColor: theme.card }]}>
              <View style={styles.row}>
                <Text style={[styles.rowText, styles.flex, { color: theme.text }]}>
                  {perm === 'denied' ? "Notifiche bloccate nelle Impostazioni dell'iPhone" : 'Notifiche spente'}
                </Text>
                <Pressable
                  onPress={async () => {
                    if (perm === 'denied') Linking.openSettings();
                    else {
                      setPerm(await askPermission());
                      onChange({ ...config }); // riprogramma con il permesso appena dato
                    }
                  }}
                  style={[styles.btn, { backgroundColor: theme.orange }]}
                >
                  <Text style={styles.btnText}>{perm === 'denied' ? 'Apri' : 'Attiva'}</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Un solo avviso per tutte le spese: due righe, ognuna apre il suo menu */}
          <View style={[styles.box, { backgroundColor: theme.card }]}>
            <Pressable
              onPress={(e) =>
                setMenu({
                  y: e.nativeEvent.pageY,
                  title: 'Quando ti avviso',
                  items: [null, ...ALERT_OPTIONS].map((m) => ({
                    label: m === null ? 'Nessuno' : alertLabel(m),
                    checked: m === before,
                    onPress: () => pickBefore(m),
                  })),
                })
              }
              style={styles.row}
            >
              <Text style={[styles.rowText, { color: theme.text }]}>Avvisami</Text>
              <Text style={[styles.value, { color: theme.secondary }]}>
                {before === null ? 'Nessuno' : alertLabel(before)}  ›
              </Text>
            </Pressable>
            {before !== null && (
              <Pressable
                onPress={(e) =>
                  setMenu({
                    y: e.nativeEvent.pageY,
                    title: "Ora delle spese senza orario (es. 'bollo il 28')",
                    items: [7, 8, 9, 10, 12, 15, 18, 20, 21].map((h) => ({
                      label: `${String(h).padStart(2, '0')}:00`,
                      checked: config.hour === h,
                      onPress: () => setHour(h),
                    })),
                  })
                }
                style={[styles.row, sep(1)]}
              >
                <Text style={[styles.rowText, { color: theme.text }]}>Spese senza ora: alle</Text>
                <Text style={[styles.value, { color: theme.secondary }]}>{String(config.hour).padStart(2, '0')}:00  ›</Text>
              </Pressable>
            )}
          </View>
          <Text style={[styles.note, { color: theme.secondary }]}>
            È l'avviso che arriva da solo per tutte le previste e le fisse ("Automatico" nel menu della campanella di ogni riga).
          </Text>

        </ScrollView>
        <AlertMenu
          visible={menu !== null}
          anchorY={menu?.y ?? 0}
          title={menu?.title}
          items={menu?.items ?? []}
          theme={theme}
          onClose={() => setMenu(null)}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
  title: { fontSize: 28, fontWeight: '700' },
  done: { fontSize: 17, fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingBottom: 40 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginTop: 22, marginBottom: 7, marginLeft: 4 },
  warnBox: { marginBottom: 4 },
  box: { borderRadius: 14, paddingHorizontal: 14, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, gap: 12 },
  rowText: { fontSize: 16 },
  sub: { fontSize: 13, marginTop: 2 },
  ok: { fontSize: 22, fontWeight: '700' },
  btn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#fff', fontSize: 14, fontWeight: '800' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '600', marginTop: -2 },
  hour: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 54, textAlign: 'center' },
  note: { fontSize: 13, marginTop: 8, marginHorizontal: 4, lineHeight: 18 },
  test: { borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 18 },
  testText: { fontSize: 16, fontWeight: '600' },
  value: { fontSize: 15, maxWidth: '55%', textAlign: 'right' },
  empty: { fontSize: 14, paddingVertical: 14, lineHeight: 19 },
  sched: { paddingVertical: 10 },
  schedWhen: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  schedBody: { fontSize: 15, marginTop: 2 },
});
