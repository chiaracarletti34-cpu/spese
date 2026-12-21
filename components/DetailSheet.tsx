// Elenco delle voci dietro un totale ("Speso", "Entrate", "Previste"), per questo mese e il precedente.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Line } from '../db';
import { formatEuro, formatLineAmount, formatShortDate, monthName } from '../lib/format';
import type { MonthRef } from '../lib/parser';
import type { Theme } from '../lib/theme';

export type DetailKind = 'spent' | 'income' | 'planned' | 'fixed' | 'due' | 'total';

const TITLES: Record<DetailKind, string> = { spent: 'Speso', income: 'Entrate', planned: 'Previste', fixed: 'Fisse', due: 'Da spendere', total: 'Totale' };

/** Le stesse regole dei totali in alto. */
export function matchesDetail(l: Line, kind: DetailKind): boolean {
  if (l.amountCents === null) return false;
  const fixed = l.recurringId !== null && l.kind === 'expense';
  if (kind === 'fixed') return fixed;
  if (kind === 'spent') return l.kind === 'expense' && l.status === 'done'; // anche le fisse, quando il loro giorno è passato
  if (kind === 'total') return l.kind === 'expense'; // tutte le spese del mese
  if (kind === 'income') return l.kind === 'income'; // ricevute e in arrivo
  if (kind === 'due') return l.kind === 'expense' && l.status === 'planned'; // previste + fisse non ancora pagate
  return (l.kind === 'expense' || l.kind === 'income') && l.status === 'planned' && !fixed;
}

/** Somma "come la vede l'utente": spese positive, entrate positive. */
const value = (l: Line) => (l.kind === 'income' ? -l.amountCents! : l.amountCents!);
/** Previste: il totale conta solo le spese, come in alto. Le entrate in arrivo restano in elenco, in verde. */
const plannedValue = (l: Line) => (l.kind === 'income' ? 0 : l.amountCents!);

interface Props {
  kind: DetailKind | null;
  month: MonthRef;
  prevMonth: MonthRef;
  lines: Line[];
  prevLines: Line[];
  theme: Theme;
  /** message = dove è finita la spesa salvata toccando Fine (se non è in questo elenco). */
  onClose: (message?: string | null) => void;
  onPick: (line: Line) => void;
  /** Solo per le previste: includo o tolgo la voce dai totali e dalla previsione del conto. */
  onToggleForecast: (line: Line) => void;
  /** Solo per le fisse: apre l'elenco delle spese fisse (data, frequenza, ferma). */
  onManageFixed?: () => void;
  /** "Aggiungi spesa": salva la riga nella nota del mese; message = errore o dove è finita. */
  onAdd: (kind: DetailKind, text: string) => { ok: boolean; message: string | null };
}

type AddResult = { ok: boolean; message: string | null };

/** "Aggiungi spesa" sotto le voci del mese: tocco, scrivo come nella nota, invio (o Fine) = salvata. */
function AddRow({ kind, theme, onAdd, saver }: Pick<Props, 'theme' | 'onAdd'> & {
  kind: DetailKind;
  /** Per il tasto Fine: salva quello che sto scrivendo. */
  saver: RefObject<(() => AddResult) | null>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const save = (): AddResult => {
    const t = text.trim();
    if (!t) {
      setOpen(false);
      return { ok: true, message: null };
    }
    const r = onAdd(kind, t);
    setMessage(r.message);
    if (r.ok) {
      setText('');
      setOpen(false);
    } // altrimenti manca la cifra: il testo resta, lo completo
    return r;
  };
  useEffect(() => {
    saver.current = save;
    return () => {
      saver.current = null;
    };
  });

  return (
    <View style={styles.add}>
      {open ? (
        <TextInput
          style={[styles.addInput, { color: theme.text, borderBottomColor: theme.orange }]}
          value={text}
          onChangeText={(v) => {
            setText(v);
            setMessage(null);
          }}
          placeholder={kind === 'fixed' ? 'es. palestra 29 il 10' : kind === 'planned' ? 'es. dentista 60 il 28' : 'es. pizza 12,50'}
          placeholderTextColor={theme.faint}
          autoFocus
          autoCorrect={false}
          returnKeyType="done"
          submitBehavior="submit"
          onSubmitEditing={save}
        />
      ) : (
        <Pressable
          onPress={() => {
            setMessage(null);
            setOpen(true);
          }}
          hitSlop={8}
        >
          <Text style={[styles.addText, { color: theme.orange }]}>Aggiungi spesa</Text>
        </Pressable>
      )}
      {message && <Text style={[styles.addMessage, { color: theme.secondary }]}>{message}</Text>}
    </View>
  );
}

export function DetailSheet({ kind, month, prevMonth, lines, prevLines, theme, onClose, onPick, onToggleForecast, onManageFixed, onAdd }: Props) {
  const saver = useRef<(() => AddResult) | null>(null);
  if (!kind) return null;

  /** Fine o tocco fuori: prima salvo quello che sto scrivendo. Se manca la cifra, con Fine resto qui. */
  const close = (stay: boolean) => {
    const r = saver.current?.() ?? null;
    if (r && !r.ok && stay) return;
    onClose(r?.ok ? r.message : null);
  };

  const pick = (ls: Line[]) =>
    ls.filter((l) => matchesDetail(l, kind)).sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
  const total = (ls: Line[]) =>
    ls.filter((l) => l.inForecast).reduce((s, l) => s + (kind === 'planned' ? plannedValue(l) : value(l)), 0);

  const cur = pick(lines);
  const prev = pick(prevLines);
  const curTotal = total(cur);
  const prevTotal = total(prev);
  const diff = curTotal - prevTotal;

  const canAdd = kind === 'spent' || kind === 'planned' || kind === 'fixed';
  const section = (m: MonthRef, items: Line[], tot: number, add = false) => (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          {monthName(m.m)[0].toUpperCase() + monthName(m.m).slice(1)} {m.y}
        </Text>
        <Text style={[styles.sectionTotal, { color: theme.text }]}>{formatEuro(tot)}</Text>
      </View>
      {items.length === 0 && <Text style={[styles.empty, { color: theme.faint }]}>Nessuna voce</Text>}
      {items.map((l) => {
        const selectable = true; // ogni voce si può togliere dai conti con la casella
        const out = selectable && !l.inForecast;
        return (
          <Pressable key={l.id} onPress={() => onPick(l)} style={[styles.row, out && styles.dim]}>
            {selectable && (
              // Casella quadrata (diversa dal pallino "fatta"): spuntata = conta nei totali e nel conto.
              <Pressable
                onPress={() => onToggleForecast(l)}
                hitSlop={12}
                style={[styles.check, { borderColor: theme.orange }, l.inForecast && { backgroundColor: theme.orange }]}
              >
                {l.inForecast && <Text style={styles.checkMark}>✓</Text>}
              </Pressable>
            )}
            <Text style={[styles.date, { color: theme.secondary }]}>{formatShortDate(l.date)}</Text>
            <Text style={[styles.desc, { color: l.status === 'planned' ? theme.orange : theme.text }]} numberOfLines={1}>
              {l.description || l.raw}
            </Text>
            <Text
              style={[
                styles.amount,
                { color: l.kind === 'income' ? theme.green : l.isEstimate ? theme.faint : theme.secondary },
                out && styles.strike,
              ]}
            >
              {formatLineAmount(l.kind, l.amountCents!, l.isEstimate, l.rangeCents)}
            </Text>
          </Pressable>
        );
      })}
      {add && <AddRow kind={kind} theme={theme} onAdd={onAdd} saver={saver} />}
    </View>
  );

  const prevName = monthName(prevMonth.m);
  const label = kind === 'planned' ? 'Spese previste' : kind === 'fixed' ? 'Spese fisse' : kind === 'due' ? 'Da spendere' : TITLES[kind];

  return (
    // Riquadro che sale dal basso, come "Saldo conto"
    <Modal visible transparent animationType="fade" onRequestClose={() => close(false)}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={styles.backdrop} onPress={() => close(false)} />
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.bar}>
          <Text style={[styles.title, { color: theme.text }]}>{TITLES[kind]}</Text>
        </View>
        <Text style={[styles.compare, { color: theme.secondary }]}>
          {label}: {diff === 0 ? `uguale a ${prevName}` : `${diff > 0 ? '+' : '−'}${formatEuro(Math.abs(diff))} rispetto a ${prevName}`}
        </Text>
        {kind === 'due' && cur.some((l) => l.recurringId !== null) && onManageFixed && (
          <Pressable onPress={onManageFixed} hitSlop={8} style={styles.manage}>
            <Text style={[styles.manageText, { color: theme.orange }]}>Spese fisse: cambia data o frequenza, ferma ›</Text>
          </Pressable>
        )}
        <Text style={[styles.hint, { color: theme.faint }]}>
          Togli la spunta a una voce per non contarla: resta nella nota, ma esce dai totali e dal saldo.
        </Text>
        <ScrollView style={styles.list} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {section(month, cur, curTotal, canAdd)}
          {section(prevMonth, prev, prevTotal)}
        </ScrollView>
        <View style={styles.buttons}>
          <Pressable onPress={() => close(true)} hitSlop={10} style={[styles.btn, { backgroundColor: theme.orange }]}>
            <Text style={styles.btnText}>Fine</Text>
          </Pressable>
        </View>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 22, paddingBottom: 34, maxHeight: '88%' },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  title: { fontSize: 22, fontWeight: '700' },
  list: { flexGrow: 0, flexShrink: 1 },
  add: { paddingHorizontal: 20, paddingVertical: 10 },
  addText: { fontSize: 17, fontWeight: '500' },
  addInput: { fontSize: 17, borderBottomWidth: 1.5, paddingVertical: 6 },
  addMessage: { fontSize: 14, marginTop: 6 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, marginTop: 12 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  btnText: { fontSize: 17, fontWeight: '600', color: '#fff' },
  compare: { fontSize: 14, paddingHorizontal: 20, marginTop: 4, marginBottom: 8, fontVariant: ['tabular-nums'] },
  content: { paddingBottom: 8 },
  section: { marginTop: 18 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 6 },
  sectionTitle: { fontSize: 20, fontWeight: '600' },
  sectionTotal: { fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  empty: { fontSize: 15, paddingHorizontal: 20, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, minHeight: 44, gap: 12 },
  date: { fontSize: 14, width: 44, fontVariant: ['tabular-nums'] },
  desc: { flex: 1, fontSize: 17 },
  amount: { fontSize: 17, fontVariant: ['tabular-nums'] },
  dim: { opacity: 0.45 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#fff', fontSize: 14, fontWeight: '800', lineHeight: 16 },
  hint: { fontSize: 13, paddingHorizontal: 20, marginTop: 2 },
  manage: { paddingHorizontal: 20, paddingTop: 10 },
  manageText: { fontSize: 15, fontWeight: '600' },
  strike: { textDecorationLine: 'line-through' },
});
