// Una riga della nota.
// Tocco sul testo = modifica. Swipe a sinistra = elimina. Pallino = segna fatta. Tocco su una stima = cifra vera.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { Line } from '../db';
import { countedCents, countsOf } from '../lib/estimate';
import { formatLineAmount, formatNumber, formatShortDate } from '../lib/format';
import { parseCents } from '../lib/parser';
import type { ThemeWithWeight as Theme } from '../lib/theme';
import { hasLineBreak } from '../lib/paste';
import { textStyleFor, type StyleKey } from '../lib/textStyle';
import { richSegments, stripMarks } from '../lib/rich';
import { RichInput, type RichApi } from './RichInput';
import { parseLineAlerts } from '../lib/alerts';

interface Props {
  line: Line;
  today: string;
  editing: boolean;
  highlighted: boolean;
  excluded: boolean;
  theme: Theme;
  onStartEdit: () => void;
  onEndEdit: (text: string) => void;
  onDelete: () => void;
  onMarkDone: () => void;
  /** Nuovo importo scritto toccando la cifra: "47,80" preciso, "~60" / "50-70" / "60?" resta una stima. */
  onAmountText: (text: string) => void;
  /** Nuova data scritta toccando il giorno: "25/12", "il 20", "domani"… */
  onDateText: (text: string) => void;
  /** Fissa "senza data" (s.d.): al posto del giorno scrivo s.d. */
  noDate?: boolean;
  /** Selezione di più righe: attiva (tocco = seleziona) e se questa riga è selezionata. */
  selecting?: boolean;
  selected?: boolean;
  /** Pressione lunga: sollevo la riga per trascinarla (o, se sto selezionando, ne prendo altre). */
  onLongPress?: (pageY: number) => void;
  onToggleSelect?: () => void;
  onToggleExcluded: () => void;
  /** Ho incollato più righe mentre modificavo questa: la prima la sostituisce, le altre diventano righe nuove. */
  onPasteLines: (text: string) => void;
  /** ↻ accanto alla riga in modifica: apre il pannellino della ricorrenza (testo attuale). */
  onOpenRepeat: (text: string, pageY: number) => void;
  /** Tocco sulla data di una fissa: pannellino della fissa (cosa, quanto, giorno, ogni quanto). */
  onOpenFixed?: () => void;
  /** Tocco sulla data: apre il calendario. */
  onOpenDate?: () => void;
  /** Stima "30-50": tocco sulla scritta sotto la riga aperta = la più alta, la più bassa, la media. */
  onCounts?: () => void;
  /** Invio: salva la riga e ne apre una nuova subito sotto. */
  onEnter: (text: string) => void;
  /** Cancella con la riga vuota: la riga sparisce e si torna a quella sopra. */
  onBackspaceEmpty: () => void;
  /** Data accanto alla riga in modifica: apre il calendario (testo attuale). */
  onEditDate?: (text: string) => void;
  /** Campanella accanto alla riga in modifica: avviso di questa spesa (testo attuale). */
  onOpenBell?: (text: string, pageY: number) => void;
  /** Barra sopra la tastiera (grassetto, corsivo…) collegata al testo in modifica. */
  accessoryId?: string;
  /** Tocco sulla campanella: impostazioni dei promemoria. */
  onBellPress?: (line: Line, pageY: number) => void;
  /** Il campo in modifica diventa quello su cui agisce la barra sopra la tastiera (B, I, U, S). */
  onInputFocus?: (api: { apply: (k: StyleKey) => void; getText: () => string }) => void;
  /** Stili attivi al cursore (per accendere B I U S nella barra). */
  onActiveStyle?: (st: string) => void;
  /** Scorri a destra: mette o toglie il pallino (come le liste di Note). */
  onSwipeRight?: () => void;
  /** Tocco sul pallino (righe non previste): spunta / togli spunta. */
  onCheckTap?: () => void;
  /** Per questa riga arriverà davvero un avviso (con "Nessuno" no). */
  hasAlert?: boolean;
  /** Avviso scelto a mano per questa riga (non quello automatico): campanella colorata. */
  customAlert?: boolean;
}

/** Testo con cui si apre la modifica dell'importo: "12,50", stima "~50", range "50-60". */
function amountStart(line: Line): string {
  const n = (c: number) => formatNumber(c, true);
  if (line.amountCents === null) return '';
  if (line.rangeCents) return `${n(line.rangeCents[0])}-${n(line.rangeCents[1])}`;
  if (line.isEstimate) return `~${n(Math.abs(line.amountCents))}`;
  return formatNumber(Math.abs(line.amountCents));
}

/** Campanella disegnata con due View: evita una libreria di icone solo per questo. */
export function Bell({ color }: { color: string }) {
  return (
    <View style={styles.bell}>
      <View style={[styles.bellDome, { borderColor: color }]} />
      <View style={[styles.bellBase, { backgroundColor: color }]} />
      <View style={[styles.bellClapper, { backgroundColor: color }]} />
    </View>
  );
}

export function LineRow(props: Props) {
  const { line, today, editing, highlighted, excluded, theme, onStartEdit, onEndEdit, onMarkDone, onAmountText, onToggleExcluded } = props;
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const [draft, setDraft] = useState(line.raw);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const editRef = useRef<ComponentRef<typeof TextInput>>(null);
  // B / I / U / S: sulla selezione, o su quello che scrivo da qui in poi (si vede subito, senza segni)
  const rich = useRef<RichApi | null>(null);
  const applyStyle = (k: StyleKey) => rich.current?.apply(k);
  const [amountDraft, setAmountDraft] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState<string | null>(null);
  // Dopo un tocco su un pulsante di ricorrenza la modifica è già chiusa: il blur non deve salvare di nuovo.
  const handled = useRef(false);
  // La modifica si apre anche senza toccare la riga (invio sopra, cancella sotto): si riparte dal testo salvato
  const [wasEditing, setWasEditing] = useState(editing);
  if (editing !== wasEditing) {
    setWasEditing(editing);
    if (editing) setDraft(line.raw);
  }
  useLayoutEffect(() => {
    if (editing) handled.current = false;
  }, [editing]);

  // Evidenziazione dalla notifica: compare subito e sfuma.
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (highlighted) glow.setValue(1);
    else Animated.timing(glow, { toValue: 0, duration: 700, useNativeDriver: true }).start();
  }, [highlighted, glow]);

  // Il PanResponder è creato una volta sola: le props aggiornate passano da qui.
  const latest = useRef({ onDelete: props.onDelete, width, onSwipeRight: props.onSwipeRight });
  latest.current = { onDelete: props.onDelete, width, onSwipeRight: props.onSwipeRight };

  const pan = useRef(
    PanResponder.create({
      // Swipe orizzontali: a sinistra elimina, a destra pallino. Il resto (scroll, cambio mese) passa oltre.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.min(70, g.dx)),
      onPanResponderRelease: (_, g) => {
        const w = latest.current.width;
        if (g.dx > 50) {
          latest.current.onSwipeRight?.();
          Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        } else if (g.dx < -w * 0.35 || g.vx < -0.8) {
          Animated.timing(x, { toValue: -w, duration: 160, useNativeDriver: true }).start(() => latest.current.onDelete());
        } else {
          Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
    }),
  ).current;

  const counts = countsOf(line);
  const isNote = line.amountCents === null;
  // Le spese fisse hanno il loro stile (↻): niente arancione e niente pallino da confermare.
  const fixed = line.recurringId !== null;
  const planned = line.status === 'planned' && !fixed;
  const textColor = theme.text; // nome sempre nero: arancioni solo cerchio, campanella e data delle previste
  const amountText = isNote ? '' : formatLineAmount(line.kind, line.amountCents!, line.isEstimate, line.rangeCents);
  // Colore dell'importo: entrate in verde, saldo come il testo, stime più chiare.
  const amountColor = line.kind === 'income' ? theme.green
    : line.kind === 'balance' ? theme.text
    : line.isEstimate ? theme.secondary : theme.text;
  // Fisse e previste mostrano sempre il giorno; le altre solo se non è oggi.
  const showDate = (!isNote || fixed) && (line.date !== today || fixed || planned);

  const commitAmount = () => {
    const text = (amountDraft ?? '').replace(/€/g, '').trim();
    setAmountDraft(null);
    if (text && text !== amountStart(line)) onAmountText(text);
  };

  let content;
  if (editing) {
    content = (
      <RichInput
        ref={editRef}
        style={[styles.text, styles.input, { color: theme.text }]}
        baseWeight={theme.weight}
        lineStyle={line.style}
        value={draft}
        onApi={(api) => (rich.current = api)}
        onActiveStyle={props.onActiveStyle}
        onFocus={() => props.onInputFocus?.({ apply: applyStyle, getText: () => draftRef.current })}
        onChangeText={(v) => {
          if (hasLineBreak(v)) props.onPasteLines(v);
          else setDraft(v);
        }}
        multiline
        scrollEnabled={false}
        autoFocus
        autoCorrect={false}
        // Come in Note: la tastiera resta aperta e si passa alla riga sotto (o sopra, con cancella)
        submitBehavior="submit"
        returnKeyType={Platform.OS === 'ios' ? 'default' : 'done'}
        onSubmitEditing={() => {
          if (handled.current) return;
          handled.current = true;
          props.onEnter(draftRef.current);
        }}
        onKeyPress={(e) => {
          if (e.nativeEvent.key !== 'Backspace' || draftRef.current !== '' || handled.current) return;
          handled.current = true;
          props.onBackspaceEmpty();
        }}
        onBlur={() => {
          if (handled.current) return;
          onEndEdit(draft);
        }}
      />
    );
    // Riga vuota: campanella e ↻ solo quando ci scrivo qualcosa
    const canRepeat = (line.raw !== '' || draft.trim() !== '') && (line.kind === 'expense' || line.kind === 'income' || line.kind === 'note');
    content = (
      <View style={styles.editRow}>
        <View style={styles.flex}>{content}</View>
        {(line.kind === 'expense' || line.kind === 'income' || fixed) && props.onEditDate && (
          // Data di qualsiasi spesa, entrata o fissa (anche senza cifra), pure se nella nota non si vede: tocco = calendario
          <Pressable
            onPress={() => {
              handled.current = true;
              props.onEditDate?.(draft);
            }}
            hitSlop={8}
            accessibilityLabel="Data"
          >
            <Text style={[styles.date, { color: planned ? theme.orange : fixed ? theme.accent : theme.secondary }]}>
              {props.noDate ? 's.d.' : formatShortDate(line.date)}
            </Text>
          </Pressable>
        )}
        {canRepeat && props.onOpenBell && (
          // Campanella = avviso di questa spesa (senza data chiede prima il giorno)
          <Pressable
            onPress={(e) => {
              handled.current = true;
              props.onOpenBell?.(draft, e.nativeEvent.pageY);
            }}
            hitSlop={10}
            style={styles.repeatBtn}
            accessibilityLabel="Avviso"
          >
            <Bell color={theme.faint} />
          </Pressable>
        )}
        {canRepeat && (
          // ↻ = pannellino per renderla fissa (o cambiare la ricorrenza se lo è già)
          <Pressable
            onPress={(e) => {
              handled.current = true;
              props.onOpenRepeat(draft, e.nativeEvent.pageY);
            }}
            hitSlop={10}
            style={styles.repeatBtn}
          >
            <Text style={[styles.repeatIcon, { color: line.recurringId !== null ? theme.accent : theme.faint }]}>↻</Text>
          </Pressable>
        )}
      </View>
    );
  } else {
    content = (
      <Pressable
        style={[styles.pressable, excluded && !props.selecting && styles.excluded]}
        onPress={() => {
          if (props.selecting) {
            props.onToggleSelect?.();
            return;
          }
          handled.current = false;
          setDraft(line.raw);
          onStartEdit();
        }}
        onLongPress={(e) => props.onLongPress?.(e.nativeEvent.pageY)}
        delayLongPress={350}
      >
        {props.selecting && (
          <View style={[styles.selCircle, { borderColor: props.selected ? theme.accent : theme.faint }, props.selected && { backgroundColor: theme.accent }]}>
            {props.selected && <Text style={styles.selTick}>✓</Text>}
          </View>
        )}
        {planned && !props.selecting && line.checkbox != null && (
          // Pallino messo su una prevista: tocco = pagata
          <Pressable onPress={onMarkDone} hitSlop={12} style={[styles.dot, { borderColor: theme.orange }]} />
        )}
        {!planned && !props.selecting && line.checkbox != null && (
          // Pallino come in Note: tocco = spunta
          <Pressable
            onPress={props.onCheckTap}
            hitSlop={12}
            style={[styles.dot, styles.checkDot, { borderColor: line.checkbox ? (fixed ? theme.accent : theme.orange) : fixed ? theme.accent : theme.faint }, line.checkbox ? { backgroundColor: fixed ? theme.accent : theme.orange } : null]}
          >
            {line.checkbox ? <Text style={styles.checkMark}>✓</Text> : null}
          </Pressable>
        )}
        <View style={styles.left}>
          <Text
            style={[
              styles.text,
              { color: textColor },
              textStyleFor(line.style, theme.weight),
              line.kind === 'balance' && styles.balanceText,
              excluded && styles.strike,
              !planned && line.checkbox === 1 && { color: theme.secondary },
            ]}
          >
            {(() => {
              // Parole in grassetto/corsivo… come scritte con B / I / U / S
              const shown = isNote && !fixed ? stripMarks(line.raw) : line.description || ' ';
              return richSegments(shown, line.raw).map((seg, i) =>
                seg.style ? <Text key={i} style={textStyleFor(seg.style, theme.weight)}>{seg.text}</Text> : seg.text,
              );
            })()}
          </Text>
          {props.customAlert && props.hasAlert && (planned || (fixed && line.status === 'planned')) && line.kind !== 'balance' && (
            // Campanella solo se l'avviso l'ho scelto a mano (l'automatico non si segna): tocco = menu dell'avviso.
            // Mentre scrivo la riga c'è sempre, nella riga e nella barra sopra la tastiera.
            <Pressable onPress={(e) => props.onBellPress?.(line, e.nativeEvent.pageY)} hitSlop={10} disabled={props.selecting || !props.onBellPress}>
              <Bell color={fixed ? theme.accent : theme.orange} />
            </Pressable>
          )}
          {showDate && dateDraft === null && (
            // Tocco sulla data = calendario per cambiarla (sotto si può anche scriverla); vale solo per questa riga
            <Pressable
              onPress={() => (props.onOpenDate ? props.onOpenDate() : setDateDraft(formatShortDate(line.date)))}
              hitSlop={8}
              disabled={props.selecting}
            >
              <Text style={[styles.date, { color: planned ? theme.orange : fixed ? theme.accent : theme.secondary }]}>
                {props.noDate ? 's.d.' : formatShortDate(line.date)}
                {parseLineAlerts(line.reminder)?.time ? ` ${parseLineAlerts(line.reminder)!.time}` : ''}
              </Text>
            </Pressable>
          )}
          {dateDraft !== null && (
            <TextInput
              style={[styles.date, styles.dateInput, { color: theme.text, borderBottomColor: theme.separator }]}
              value={dateDraft}
              onChangeText={setDateDraft}
              keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
              returnKeyType="done"
              autoFocus
              selectTextOnFocus
              placeholder="gg/mm"
              placeholderTextColor={theme.faint}
              submitBehavior="blurAndSubmit"
              onBlur={() => {
                const t = (dateDraft ?? '').trim();
                setDateDraft(null);
                if (t && t !== formatShortDate(line.date)) props.onDateText(t);
              }}
            />
          )}
        </View>
        {!isNote && amountDraft !== null && (
          <TextInput
            style={[styles.amount, styles.amountInput, { color: theme.text, borderBottomColor: theme.separator }]}
            value={amountDraft}
            onChangeText={setAmountDraft}
            // iOS: la tastiera "decimal-pad" non ha il tasto invio, questa sì
            keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
            returnKeyType="done"
            autoFocus
            selectTextOnFocus
            placeholder="es. 12,50 · ~50 · 50-60"
            placeholderTextColor={theme.faint}
            submitBehavior="blurAndSubmit"
            onBlur={commitAmount}
          />
        )}
        {!isNote && amountDraft === null && (
          // Tocco sull'importo = lo cambio subito (le stime diventano precise).
          <Pressable
            onPress={() => setAmountDraft(amountStart(line))}
            disabled={props.selecting}
            hitSlop={10}
          >
            <Text
              style={[styles.amount, { color: amountColor, fontWeight: theme.weight }, line.kind === 'balance' && styles.balanceText, excluded && styles.strike]}
            >
              {amountText}
            </Text>
          </Pressable>
        )}
      </Pressable>
    );
  }

  return (
    <View style={[styles.wrap, { backgroundColor: theme.danger }]}>
      <Text style={styles.deleteLabel}>Elimina</Text>
      <Animated.View
        style={[styles.row, { backgroundColor: theme.bg, transform: [{ translateX: x }] }]}
        {...(editing || amountDraft !== null || dateDraft !== null || props.selecting ? {} : pan.panHandlers)}
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.highlight, opacity: glow }]}
        />
        {props.selecting && props.selected && (
          // Righe selezionate evidenziate come il testo selezionato in Note
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.highlight }]} />
        )}
        {content}
        {editing && line.rangeCents && (line.kind === 'expense' || line.kind === 'income') && (
          // Stima con due cifre: sotto la riga aperta (con la tastiera), quale conto
          <Pressable
            onPress={props.onCounts}
            disabled={!props.onCounts}
            hitSlop={8}
            style={styles.estimate}
          >
            <Text style={[styles.date, { color: theme.secondary }]}>
              {`conto la ${counts === 'media' ? '' : 'più '}${counts}: ${formatNumber(countedCents(line), true)} €`}
            </Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  deleteLabel: { position: 'absolute', right: 20, color: '#fff', fontWeight: '600', fontSize: 15 },
  row: { paddingHorizontal: 20 },
  pressable: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, minHeight: 44 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, marginRight: 10 },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12 },
  text: { fontSize: 17, flexShrink: 1 },
  input: { paddingVertical: 10, minHeight: 44 },
  date: { fontSize: 13 },
  amount: { fontSize: 17, fontVariant: ['tabular-nums'] },
  balanceText: { fontWeight: '600' },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  estimate: { alignSelf: 'flex-start', marginTop: -8, paddingBottom: 10 },
  flex: { flex: 1 },
  repeatBtn: { paddingHorizontal: 4, paddingVertical: 2 },
  repeatIcon: { fontSize: 18 },
  excluded: { opacity: 0.35 },
  strike: { textDecorationLine: 'line-through' },
  checkDot: { alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#fff', fontSize: 11, fontWeight: '800', marginTop: -1 },
  selCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, marginRight: 10, alignItems: 'center', justifyContent: 'center' },
  selTick: { color: '#fff', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  dateInput: { minWidth: 56, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 0 },
  amountInput: { minWidth: 70, textAlign: 'right', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 0 },
  bell: { width: 13, height: 15, alignItems: 'center', marginLeft: 2 },
  bellDome: {
    width: 10, height: 10, marginTop: 1,
    borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 1, borderBottomRightRadius: 1,
    borderWidth: 1.6, borderBottomWidth: 0,
  },
  bellBase: { width: 13, height: 1.6, borderRadius: 1 },
  bellClapper: { width: 4, height: 2.5, marginTop: 0.5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
});
