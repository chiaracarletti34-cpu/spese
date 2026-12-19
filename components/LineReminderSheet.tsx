// "Avviso" di una spesa, come in Calendario: tutto il giorno o con l'ora, primo e secondo avviso.
// Di base gli avvisi sono automatici (impostazioni generali); qui si cambiano solo per questa spesa.
// Per una fissa vale per tutti i suoi mesi.
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { Line } from '../db';
import { alertLabel, alertOptions, defaultAlerts, hhmm, type LineAlerts } from '../lib/alerts';
import type { ReminderConfig } from '../lib/reminder';
import type { Theme } from '../lib/theme';

interface Props {
  line: Line | null;
  value: LineAlerts | null;
  general: ReminderConfig;
  theme: Theme;
  onSave: (la: LineAlerts | null) => void;
  onClose: () => void;
  onOpenGeneral: () => void;
}

type Slot = 0 | 1;

export function LineReminderSheet({ line, value, general, theme, onSave, onClose, onOpenGeneral }: Props) {
  const [allDay, setAllDay] = useState(true);
  const [h, setH] = useState(9);
  const [mi, setMi] = useState(0);
  const [alerts, setAlerts] = useState<number[] | null>(null);
  const [open, setOpen] = useState<Slot | null>(null);

  useEffect(() => {
    if (!line) return;
    const t = value?.time ?? null;
    setAllDay(!t);
    setH(t ? Number(t.slice(0, 2)) : 9);
    setMi(t ? Number(t.slice(3, 5)) : 0);
    setAlerts(value?.alerts ?? null);
    setOpen(null);
  }, [line, value]);

  if (!line) return null;
  const time = allDay ? null : hhmm(h, mi);
  const effective = alerts ?? [...defaultAlerts(time, general)].sort((a, b) => b - a);
  const options = alertOptions(time, general.hour);
  const fixed = line.recurringId !== null;

  const pick = (slot: Slot, m: number | null) => {
    const cur: (number | null)[] = [effective[0] ?? null, effective[1] ?? null];
    cur[slot] = m;
    setAlerts(cur.filter((x): x is number => x !== null));
    setOpen(null);
  };

  const save = () => {
    if (!time && alerts === null) onSave(null);
    else onSave({ time, alerts });
  };

  const stepper = (val: string, dec: () => void, inc: () => void) => (
    <View style={styles.stepper}>
      <Pressable onPress={dec} hitSlop={6} style={[styles.step, { backgroundColor: theme.bg }]}>
        <Text style={[styles.stepText, { color: theme.text }]}>−</Text>
      </Pressable>
      <Text style={[styles.stepVal, { color: theme.text }]}>{val}</Text>
      <Pressable onPress={inc} hitSlop={6} style={[styles.step, { backgroundColor: theme.bg }]}>
        <Text style={[styles.stepText, { color: theme.text }]}>+</Text>
      </Pressable>
    </View>
  );

  const slotRow = (slot: Slot, title: string) => {
    const v = effective[slot];
    return (
      <View key={slot}>
        <Pressable
          onPress={() => setOpen(open === slot ? null : slot)}
          style={[styles.row, slot === 1 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}
        >
          <Text style={[styles.rowText, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.value, { color: theme.secondary }]} numberOfLines={1}>
            {v === undefined ? 'Nessuno' : alertLabel(v, time)}  {open === slot ? '⌃' : '›'}
          </Text>
        </Pressable>
        {open === slot && (
          <View style={[styles.options, { borderTopColor: theme.separator }]}>
            {[null, ...options].map((m) => {
              const on = m === null ? v === undefined : v === m;
              return (
                <Pressable key={String(m)} onPress={() => pick(slot, m)} style={styles.option}>
                  <Text style={[styles.optionText, { color: on ? theme.orange : theme.text }]}>
                    {m === null ? 'Nessuno' : alertLabel(m, time)}
                  </Text>
                  {on && <Text style={[styles.tick, { color: theme.orange }]}>✓</Text>}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: theme.bg }]}>
          <Text style={[styles.title, { color: theme.text }]}>Avviso</Text>
          <Text style={[styles.help, { color: theme.secondary }]} numberOfLines={2}>
            {line.description || 'spesa'} · {line.date.slice(8, 10)}/{line.date.slice(5, 7)}
            {fixed ? ' · fissa: vale per tutti i mesi' : ''}
          </Text>

          <ScrollView style={styles.scroll}>
            <View style={[styles.box, { backgroundColor: theme.card }]}>
              <View style={styles.row}>
                <Text style={[styles.rowText, { color: theme.text }]}>Tutto il giorno</Text>
                <Switch
                  value={allDay}
                  onValueChange={(v) => {
                    setAllDay(v);
                    setAlerts(null); // le scelte cambiano (giorni ↔ minuti): torno agli automatici
                    setOpen(null);
                  }}
                  trackColor={{ true: theme.orange, false: theme.separator }}
                />
              </View>
              {!allDay && (
                <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
                  <Text style={[styles.rowText, { color: theme.text }]}>Ora</Text>
                  <View style={styles.time}>
                    {stepper(String(h).padStart(2, '0'), () => setH((x) => (x + 23) % 24), () => setH((x) => (x + 1) % 24))}
                    <Text style={[styles.colon, { color: theme.text }]}>:</Text>
                    {stepper(String(mi).padStart(2, '0'), () => setMi((x) => (x + 55) % 60), () => setMi((x) => (x + 5) % 60))}
                  </View>
                </View>
              )}
            </View>

            <View style={[styles.box, { backgroundColor: theme.card }]}>
              {slotRow(0, 'Avviso')}
              {slotRow(1, 'Secondo avviso')}
            </View>
            <Text style={[styles.note, { color: theme.secondary }]}>
              {alerts === null ? 'Automatico: come per tutte le spese.' : 'Scelto da te per questa spesa.'}
            </Text>
            {alerts !== null && (
              <Pressable onPress={() => setAlerts(null)} hitSlop={8} style={styles.link}>
                <Text style={[styles.linkText, { color: theme.orange }]}>Torna agli avvisi automatici</Text>
              </Pressable>
            )}
            <Pressable onPress={onOpenGeneral} hitSlop={8} style={styles.link}>
              <Text style={[styles.linkText, { color: theme.orange }]}>Cambia gli avvisi automatici ›</Text>
            </Pressable>
          </ScrollView>

          <View style={styles.buttons}>
            <Pressable onPress={onClose} hitSlop={10} style={styles.btn}>
              <Text style={[styles.btnText, { color: theme.secondary }]}>Annulla</Text>
            </Pressable>
            <Pressable onPress={save} hitSlop={10} style={[styles.btn, { backgroundColor: theme.orange }]}>
              <Text style={[styles.btnText, styles.white]}>Salva</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 22, paddingBottom: 34, maxHeight: '90%' },
  title: { fontSize: 22, fontWeight: '700' },
  help: { fontSize: 14, marginTop: 4 },
  scroll: { flexGrow: 0 },
  box: { borderRadius: 14, marginTop: 14, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, gap: 12 },
  rowText: { fontSize: 16 },
  value: { fontSize: 15, flexShrink: 1, textAlign: 'right' },
  options: { borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: 4 },
  option: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingLeft: 10 },
  optionText: { fontSize: 15 },
  tick: { fontSize: 16, fontWeight: '700' },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  colon: { fontSize: 18, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 18, fontWeight: '600', marginTop: -2 },
  stepVal: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 24, textAlign: 'center' },
  note: { fontSize: 13, marginTop: 8, marginHorizontal: 4 },
  link: { alignSelf: 'center', paddingVertical: 10 },
  linkText: { fontSize: 15, fontWeight: '600' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  btnText: { fontSize: 17, fontWeight: '600' },
  white: { color: '#fff' },
});
