// "Aggiungi spesa" in fondo a un elenco: tocco, scrivo come nella nota, invio (o Fine) = salvata.
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type ScrollView } from 'react-native';
import type { Theme } from '../lib/theme';

export type AddKind = 'spent' | 'planned' | 'fixed';
/** ok false = manca la cifra; message = errore, o dove è finita se non è in questo elenco. */
export type AddResult = { ok: boolean; message: string | null };
/** Salvataggi in sospeso, uno per ogni "Aggiungi spesa" aperto: li chiama il tasto Fine. */
export type Savers = Map<AddKind, () => AddResult>;

const EXAMPLES: Record<AddKind, string> = { spent: 'es. pizza 12,50', planned: 'es. dentista 60 il 28', fixed: 'es. palestra 29 il 10' };

/** Fine: salvo quello che sto scrivendo. ok false = in una riga manca la cifra. */
export function saveAll(savers: Savers): AddResult {
  const results = [...savers.values()].map((save) => save());
  return { ok: results.every((r) => r.ok), message: results.find((r) => r.ok && r.message)?.message ?? null };
}

interface Props {
  kind: AddKind;
  theme: Theme;
  padding?: number;
  onAdd: (kind: AddKind, text: string) => AddResult;
  savers: RefObject<Savers>;
  /** Elenco che scorre e il suo contenuto: con la tastiera aperta porto la riga in vista. */
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>;
  content: RefObject<ComponentRef<typeof View> | null>;
}

export function AddExpense({ kind, theme, padding = 0, onAdd, savers, scroll, content }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const box = useRef<ComponentRef<typeof View>>(null);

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
    const map = savers.current;
    map.set(kind, save);
    return () => {
      map.delete(kind);
    };
  });

  const reveal = () =>
    setTimeout(() => {
      if (!box.current || !content.current) return;
      box.current.measureLayout(content.current, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 60), animated: true }), () => {});
    }, 350); // dopo che la tastiera è salita

  return (
    <View ref={box} collapsable={false} style={[styles.box, { paddingHorizontal: padding }]}>
      {open ? (
        <TextInput
          style={[styles.input, { color: theme.text, borderBottomColor: theme.orange }]}
          value={text}
          onChangeText={(v) => {
            setText(v);
            setMessage(null);
          }}
          placeholder={EXAMPLES[kind]}
          placeholderTextColor={theme.faint}
          autoFocus
          onFocus={reveal}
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
          <Text style={[styles.text, { color: theme.orange }]}>Aggiungi spesa</Text>
        </Pressable>
      )}
      {message && <Text style={[styles.message, { color: theme.secondary }]}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingVertical: 10 },
  text: { fontSize: 17, fontWeight: '500' },
  input: { fontSize: 17, borderBottomWidth: 1.5, paddingVertical: 6 },
  message: { fontSize: 14, marginTop: 6 },
});
