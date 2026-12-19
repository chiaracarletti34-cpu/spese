// Lista "Da comprare": una riga per cosa, pallino per spuntarla. Niente prezzi, niente totali.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addShopping, clearShoppingDone, deleteShopping, listShopping, setShoppingDone, updateShopping, type ShoppingItem,
} from '../db';
import type { ThemeWithWeight as Theme } from '../lib/theme';
import { hasLineBreak, splitPasted } from '../lib/paste';

interface Props {
  visible: boolean;
  theme: Theme;
  onClose: () => void;
  onChange: () => void; // per aggiornare il numerino in alto
}

export function ShoppingSheet({ visible, theme, onClose, onChange }: Props) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const reload = () => {
    setItems(listShopping());
    onChange();
  };

  useEffect(() => {
    if (visible) setItems(listShopping());
  }, [visible]);

  const add = () => {
    const t = draft.trim();
    if (!t) return;
    addShopping(t);
    setDraft('');
    reload();
  };

  const endEdit = (item: ShoppingItem) => {
    setEditing(null);
    const t = editText.trim();
    if (t === item.text) return;
    if (!t) deleteShopping(item.id);
    else updateShopping(item.id, t);
    reload();
  };

  const anyDone = items.some((i) => i.done);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.bg }]} edges={['bottom']}>
        <View style={styles.flex}>
          <View style={styles.bar}>
            <Text style={[styles.title, { color: theme.text }]}>Da comprare</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={[styles.close, { color: theme.orange }]}>Fine</Text>
            </Pressable>
          </View>

          <FlatList
            data={items}
            keyExtractor={(i) => String(i.id)}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            renderItem={({ item }) => (
              <View style={styles.row}>
                <Pressable
                  onPress={() => {
                    setShoppingDone(item.id, !item.done);
                    reload();
                  }}
                  hitSlop={12}
                  style={[styles.circle, { borderColor: item.done ? theme.orange : theme.faint }, item.done && { backgroundColor: theme.orange }]}
                >
                  {item.done && <Text style={styles.tick}>✓</Text>}
                </Pressable>
                {editing === item.id ? (
                  <TextInput
                    style={[styles.text, styles.flex, { color: theme.text, fontWeight: theme.weight }]}
                    value={editText}
                    onChangeText={setEditText}
                    autoFocus
                    submitBehavior="blurAndSubmit"
                    returnKeyType="done"
                    onBlur={() => endEdit(item)}
                  />
                ) : (
                  <Pressable
                    style={styles.flex}
                    onPress={() => {
                      setEditText(item.text);
                      setEditing(item.id);
                    }}
                  >
                    <Text style={[styles.text, { color: item.done ? theme.faint : theme.text, fontWeight: theme.weight }, item.done && styles.strike]}>
                      {item.text}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
            ListFooterComponent={
              <>
                <View style={styles.row}>
                  <View style={[styles.circle, { borderColor: theme.separator }]} />
                  <TextInput
                    ref={inputRef}
                    style={[styles.text, styles.flex, { color: theme.text, fontWeight: theme.weight }]}
                    value={draft}
                    onChangeText={(v) => {
                      // Lista incollata: una cosa per riga.
                      if (hasLineBreak(v)) {
                        splitPasted(v).forEach((t) => addShopping(t));
                        setDraft('');
                        reload();
                      } else setDraft(v);
                    }}
                    multiline
                    scrollEnabled={false}
                    placeholder={items.length ? 'Aggiungi…' : 'es. latte, pane, regalo per la mamma'}
                    placeholderTextColor={theme.faint}
                    submitBehavior="submit"
                    returnKeyType="done"
                    onSubmitEditing={add}
                  />
                </View>
                {anyDone && (
                  <Pressable
                    onPress={() => {
                      clearShoppingDone();
                      reload();
                    }}
                    style={styles.clear}
                    hitSlop={8}
                  >
                    <Text style={[styles.clearText, { color: theme.secondary }]}>Togli quelle già prese</Text>
                  </Pressable>
                )}
                <Pressable style={styles.tapArea} onPress={() => inputRef.current?.focus()} />
              </>
            }
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 },
  title: { fontSize: 28, fontWeight: '700' },
  close: { fontSize: 17, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, minHeight: 46 },
  circle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  text: { fontSize: 17, paddingVertical: 10 },
  strike: { textDecorationLine: 'line-through' },
  clear: { paddingHorizontal: 20, paddingTop: 14 },
  clearText: { fontSize: 15 },
  tapArea: { height: 300 },
});
