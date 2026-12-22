// "Saldo conto": tocco sul saldo in alto.
// Semplice: saldo di oggi (tocco sul numero = lo cambio), le spese/entrate che devono ancora arrivare
// (tocco = non la conto) e il saldo previsto a fine mese.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { BalanceValue, Movement } from '../lib/balance';
import { formatEuro, formatNumber } from '../lib/format';
import { parseCents } from '../lib/parser';
import type { Theme } from '../lib/theme';
import { AddExpense, saveAll, type AddKind, type AddResult, type Savers } from './AddExpense';

interface Props {
  visible: boolean;
  current: number | null;
  theme: Theme;
  onSave: (cents: number) => void;
  /** message = dove è finita la spesa salvata toccando Fine (se non è in questo elenco). */
  onClose: (message?: string | null) => void;
  canRemove: boolean;
  onRemove: () => void;
  /** Saldo impostato da cui parte il calcolo e movimenti successivi fino a fine mese. */
  anchor: Movement | null;
  items: Movement[];
  today: string;
  /** Saldo di oggi (null se il mese guardato non è quello corrente) e a fine mese. */
  todayValue: BalanceValue | null;
  endValue: BalanceValue | null;
  endLabel: string;
  onToggle: (id: number) => void;
  /** Tocco sulla data del saldo: la cambio (il saldo può essere di qualche giorno fa). */
  onPickDate: () => void;
  /** "Aggiungi spesa" in fondo a ogni gruppo: la riga va anche nella nota. */
  onAdd: (kind: AddKind, text: string) => AddResult;
  /** Interruttori: ogni gruppo conta (tutto insieme) nel saldo totale. */
  countSpent: boolean;
  onCountSpent: (on: boolean) => void;
  countPlanned: boolean;
  countFixed: boolean;
  onCountPlanned: (on: boolean) => void;
  onCountFixed: (on: boolean) => void;
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function AccountSheet(p: Props) {
  const { visible, current, theme } = p;
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [inline, setInline] = useState(false);

  useEffect(() => {
    if (visible) {
      setText(current === null ? '' : formatNumber(current));
      setError(false);
      setEditing(!p.canRemove); // senza saldo si apre direttamente il campo
      setInline(false);
    }
  }, [visible, current, p.canRemove]);

  const save = () => {
    const clean = text.replace(/[€\s]/g, '');
    const negative = clean.startsWith('-');
    const cents = parseCents(negative ? clean.slice(1) : clean);
    if (cents === null) {
      setError(true);
      return false;
    }
    p.onSave(negative ? -cents : cents);
    return true;
  };

  // Tutto quello che succede dopo il saldo (fatte da quel giorno, previste e fisse fino a fine mese).
  const fixed = p.items.filter((m) => m.fixed);
  const planned = p.items.filter((m) => !m.fixed && m.status === 'planned');
  const done = p.items.filter((m) => !m.fixed && m.status !== 'planned');
  const groups = [
    { kind: 'spent' as AddKind, title: done.some((m) => m.amountCents < 0) ? 'Già fatte' : 'Già spese', items: done, on: p.countSpent, onChange: p.onCountSpent },
    { kind: 'planned' as AddKind, title: 'Previste', items: planned, on: p.countPlanned, onChange: p.onCountPlanned },
    { kind: 'fixed' as AddKind, title: 'Fisse', items: fixed, on: p.countFixed, onChange: p.onCountFixed },
  ];

  const savers = useRef<Savers>(new Map());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  /** Fine o tocco fuori: prima salvo la spesa che sto scrivendo. Se manca la cifra, con Fine resto qui. */
  const close = (stay: boolean) => {
    const r = saveAll(savers.current);
    if (!r.ok && stay) return;
    p.onClose(r.message);
  };

  /** Una voce con la sua casella; off = interruttore del gruppo spento: resta visibile ma sbiadita e non conta. */
  const row = (m: Movement, off: boolean) => {
    const on = m.inForecast !== false && !off;
    const income = m.amountCents < 0;
    return (
      // Come in "Da spendere": casella spuntata = la conto; tocco sulla casella o sulla voce = non la conto / la riconto
      <Pressable key={m.id} disabled={off} onPress={() => p.onToggle(m.id)} style={[styles.line, styles.mRowFull, !on && styles.dim]}>
        <View style={[styles.check, { borderColor: theme.orange }, on && { backgroundColor: theme.orange }]}>
          {on && <Text style={styles.checkMark}>✓</Text>}
        </View>
        <Text style={[styles.mDate, { color: theme.secondary }]}>{dm(m.date)}</Text>
        <Text style={[styles.mDesc, { color: m.status === 'planned' ? theme.orange : theme.text }]} numberOfLines={1}>
          {m.description || (income ? 'entrata' : 'spesa')}
        </Text>
        <Text style={[styles.mAmount, { color: income ? theme.green : m.isEstimate ? theme.faint : theme.secondary }, !on && styles.strike]}>
          {income ? '+' : ''}{formatEuro(Math.abs(m.amountCents))}
        </Text>
      </Pressable>
    );
  };

  // Il saldo come l'ho scritto, con il suo giorno.
  const shownToday = p.anchor?.amountCents ?? current ?? 0;
  const anchorDate = p.anchor?.date ?? p.today;
  const view = (
    <>
      <Text style={[styles.title, { color: theme.text }]}>Saldo conto</Text>

      <View style={[styles.line, styles.firstLine]}>
        <Text style={[styles.lineLabel, { color: theme.text }]}>
          Saldo del{' '}
          <Text style={[styles.editable, { color: theme.accent, textDecorationColor: theme.faint }]} onPress={p.onPickDate} suppressHighlighting>
            {dm(anchorDate)}
          </Text>
        </Text>
        {inline ? (
          <View style={styles.inlineRow}>
            <TextInput
              style={[styles.anchorInput, { color: theme.text, borderBottomColor: error ? theme.danger : theme.orange }]}
              value={text}
              onChangeText={(v) => {
                setText(v);
                setError(false);
              }}
              keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
              returnKeyType="done"
              autoFocus
              selectTextOnFocus
              onSubmitEditing={save}
              onBlur={() => {
                // anche toccando fuori salvo quello che ho scritto (pure 0 €)
                if (text.trim() && text !== formatNumber(shownToday) && !save()) return; // non valido: resto qui
                setInline(false);
              }}
            />
            <Text style={[styles.lineValue, { color: theme.secondary }]}> €</Text>
          </View>
        ) : (
          // Tocco sul numero: scrivo il saldo che vedo in banca
          <Pressable
            onPress={() => {
              setText(formatNumber(shownToday));
              setInline(true);
            }}
            hitSlop={10}
          >
            <Text style={[styles.lineValue, styles.editable, { color: theme.text, textDecorationColor: theme.faint }]}>
              {formatEuro(shownToday)}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Tre gruppi uguali: l'interruttore vale per tutto il gruppo, la casella per una voce sola */}
      <ScrollView ref={scroll} style={styles.list} keyboardShouldPersistTaps="handled">
        <View ref={content} collapsable={false}>
          {groups.map((g) => (
            <View key={g.kind} style={[styles.groupBox, { borderTopColor: theme.separator }]}>
              <View style={styles.line}>
                <Text style={[styles.lineLabel, styles.group, { color: theme.text }]}>{g.title}</Text>
                <Switch value={g.on} onValueChange={g.onChange} />
              </View>
              {g.items.map((m) => row(m, !g.on))}
              <AddExpense kind={g.kind} theme={theme} onAdd={p.onAdd} savers={savers} scroll={scroll} content={content} />
            </View>
          ))}
        </View>
      </ScrollView>

      {p.endValue && (
        <View style={[styles.line, styles.endLine, { borderTopColor: theme.separator }]}>
          <Text style={[styles.lineLabel, styles.bold, { color: theme.text }]}>{p.endLabel}</Text>
          <Text style={[styles.lineValue, styles.bold, { color: p.endValue.value < 0 ? theme.danger : theme.accent }]}>
            {formatEuro(p.endValue.value)}
          </Text>
        </View>
      )}

      <View style={styles.buttons}>
        <Pressable onPress={p.onRemove} hitSlop={10} style={[styles.btn, styles.remove]}>
          <Text style={[styles.small, { color: theme.danger }]}>Togli saldo</Text>
        </Pressable>
        <Pressable onPress={() => close(true)} hitSlop={10} style={[styles.btn, { backgroundColor: theme.orange }]}>
          <Text style={[styles.btnText, styles.primaryText]}>Fine</Text>
        </Pressable>
      </View>
    </>
  );

  const form = (
    <>
      <Text style={[styles.title, { color: theme.text }]}>Saldo conto di oggi</Text>
      <Text style={[styles.help, { color: theme.secondary }]}>
        Facoltativo. Scrivi il saldo che vedi nell'app della banca: da qui l'app toglie le spese e aggiunge le entrate
        che segni. Quando non ti torna, aggiornalo.
      </Text>
      <View style={[styles.inputRow, { borderBottomColor: error ? theme.danger : theme.separator }]}>
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={text}
          onChangeText={(v) => {
            setText(v);
            setError(false);
          }}
          placeholder="0,00"
          placeholderTextColor={theme.faint}
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
          returnKeyType="done"
          autoFocus
          selectTextOnFocus
          onSubmitEditing={save}
        />
        <Text style={[styles.euro, { color: theme.secondary }]}>€</Text>
      </View>
      {error && <Text style={[styles.error, { color: theme.danger }]}>Cifra non valida: scrivi ad esempio 2.340,50</Text>}
      <View style={styles.buttons}>
        <Pressable onPress={p.canRemove ? () => setEditing(false) : () => p.onClose()} hitSlop={10} style={[styles.btn, styles.remove]}>
          <Text style={[styles.btnText, { color: theme.secondary }]}>Annulla</Text>
        </Pressable>
        <Pressable onPress={save} hitSlop={10} style={[styles.btn, { backgroundColor: theme.orange }]}>
          <Text style={[styles.btnText, styles.primaryText]}>Salva</Text>
        </Pressable>
      </View>
    </>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => close(false)}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={() => close(false)} />
        <View style={[styles.card, { backgroundColor: theme.card }]}>{editing ? form : view}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 22, paddingBottom: 34, maxHeight: '88%' },
  title: { fontSize: 22, fontWeight: '700' },
  help: { fontSize: 14, lineHeight: 19, marginTop: 6 },
  list: { flexGrow: 0, flexShrink: 1, maxHeight: 420 },
  group: { fontWeight: '600' },
  groupBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  listContent: { paddingBottom: 6 },
  anchor: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  anchorLabel: { fontSize: 15 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 12 },
  firstLine: { marginTop: 10 },
  endLine: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4, paddingTop: 14 },
  lineLabel: { fontSize: 17 },
  lineValue: { fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  small: { fontSize: 15, fontWeight: '500' },
  inlineRow: { flexDirection: 'row', alignItems: 'center' },
  anchorInput: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 90, textAlign: 'right', borderBottomWidth: 1.5, paddingVertical: 2 },
  editable: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  inlineHelp: { fontSize: 13, marginTop: 6, marginLeft: 4 },
  anchorValue: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginTop: 16, marginBottom: 4 },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  mDesc: { flex: 1, fontSize: 17 },
  mRowFull: { justifyContent: 'flex-start', minHeight: 44 },
  mDate: { fontSize: 14, width: 44, fontVariant: ['tabular-nums'] },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#fff', fontSize: 14, fontWeight: '800', lineHeight: 16 },
  dim: { opacity: 0.45 },
  mAmount: { fontSize: 17, fontVariant: ['tabular-nums'] },
  strike: { textDecorationLine: 'line-through' },
  empty: { fontSize: 14, marginTop: 14 },
  totals: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8, paddingTop: 8 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  totalLabel: { fontSize: 16 },
  totalValue: { fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  bold: { fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.5, marginTop: 18 },
  input: { flex: 1, fontSize: 34, fontWeight: '600', paddingVertical: 8, fontVariant: ['tabular-nums'] },
  euro: { fontSize: 28, marginLeft: 8 },
  error: { fontSize: 13, marginTop: 6 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 18 },
  btn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  btnText: { fontSize: 17, fontWeight: '600' },
  remove: { marginRight: 'auto', paddingHorizontal: 0 },
  primaryText: { color: '#fff' },
});
