// Campo di scrittura con stili visibili: tocco B e quello che scrivo esce già in grassetto (così I, U, S).
// Fuori riceve e restituisce il testo con i segni (**…**), come prima: il resto dell'app non cambia.
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Text, TextInput, type TextInputProps, type TextStyle } from 'react-native';
import { applyEdit, parseMarked, runs, serialize, styleAt, toggleRange, toggleTyping, type Styled } from '../lib/richEdit';
import { textStyleFor, type StyleKey } from '../lib/textStyle';

export interface RichApi {
  apply: (k: StyleKey) => void;
}

interface Props extends Omit<TextInputProps, 'value' | 'onChangeText' | 'children'> {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  /** Testo con i segni. */
  value: string;
  onChangeText: (raw: string) => void;
  /** Peso normale del testo (dal tema) e stile dell'intera riga, se c'è. */
  baseWeight: TextStyle['fontWeight'];
  lineStyle?: string;
  /** Il campo è attivo: pulsanti B I U S collegati a lui. */
  onApi?: (api: RichApi) => void;
  /** Stili attivi al cursore, per accendere B I U S nella barra. */
  onActiveStyle?: (st: string) => void;
}

export function RichInput({ ref, value, onChangeText, baseWeight, lineStyle, onApi, onActiveStyle, onFocus, onSelectionChange, ...rest }: Props) {
  // Lettere con stili; si rilegge dal testo solo se è cambiato da fuori.
  const [cur, setCur] = useState<Styled>(() => parseMarked(value));
  const shown = serialize(cur) === value ? cur : parseMarked(value);
  const latest = useRef(shown);
  useEffect(() => {
    latest.current = shown;
  });
  const sel = useRef({ start: 0, end: 0 });
  // Stile scelto col pulsante per le prossime lettere (null = come la lettera prima).
  const typing = useRef<string | null>(null);

  const report = () => {
    const s = latest.current;
    const { start, end } = sel.current;
    onActiveStyle?.(typing.current ?? (start < end ? s.st.slice(start, end).reduce((a, x) => [...a].filter((k) => x.includes(k)).join('')) : styleAt(s, start)));
  };

  const update = (next: Styled) => {
    latest.current = next;
    setCur(next);
    onChangeText(serialize(next));
  };

  const apply = (k: StyleKey) => {
    const s = latest.current;
    const { start, end } = sel.current;
    if (start < end) update(toggleRange(s, start, end, k));
    else typing.current = toggleTyping(typing.current ?? styleAt(s, start), k);
    report();
  };

  return (
    <TextInput
      ref={ref}
      {...rest}
      onFocus={(e) => {
        typing.current = null;
        onApi?.({ apply });
        report();
        onFocus?.(e);
      }}
      onSelectionChange={(e) => {
        sel.current = e.nativeEvent.selection;
        report();
        onSelectionChange?.(e);
      }}
      onChangeText={(plain) => {
        const next = applyEdit(latest.current, plain, typing.current);
        typing.current = null;
        update(next);
      }}
    >
      {runs(shown).map((r, i) => (
        <Text key={i} style={textStyleFor(`${lineStyle ?? ''}${r.st}`, baseWeight)}>
          {r.text}
        </Text>
      ))}
    </TextInput>
  );
}
