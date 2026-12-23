// Tutorial guidato: un fumetto con la freccetta sulla schermata vera. Una lezione a ogni apertura per le prime 4,
// poi si ritrovano tutte in "Tutorial", in fondo al calendario.
import { useSyncExternalStore } from 'react';

/** Cose che faccio nell'app e che fanno passare al fumetto dopo. */
export type TourEvent = 'line' | 'planned' | 'fixed' | 'title' | 'tagged' | 'account' | 'moved' | 'removed' | 'undone' | 'calendar' | 'balance';
export type TourTarget = 'input' | 'spent' | 'planned' | 'fixed' | 'account' | 'row' | 'header' | 'undo' | 'month' | 'search' | 'balance' | 'share';
export type TourPlace = 'note' | 'calendar';

export interface TourStep {
  target: TourTarget;
  text: string;
  /** Dove sta il punto indicato (senza = nella nota). */
  place?: TourPlace;
  /** Passa da solo quando lo faccio; senza, si va avanti con il tasto. */
  done?: TourEvent;
  /** Solo se nella nota non c'è ancora nessuna voce da usare. */
  ifEmpty?: boolean;
}
export interface Lesson { title: string; sub: string; steps: TourStep[] }

export const LESSONS: Lesson[] = [
  {
    title: 'Scrivere una spesa', sub: 'E il conto si fa da solo',
    steps: [
      { target: 'input', text: 'Scrivi pizza 12 e premi invio', done: 'line' },
      { target: 'spent', text: 'Il conto si fa da solo' },
    ],
  },
  {
    title: 'Previste e fisse', sub: 'Quello che deve arrivare e quello che si ripete',
    steps: [
      { target: 'input', text: 'Deve ancora arrivare? Scrivi regalo 30 domani', done: 'planned' },
      { target: 'planned', text: 'Le spese future finiscono qui' },
      { target: 'input', text: 'Si ripete? Scrivi luce 40 ogni mese', done: 'fixed' },
      { target: 'fixed', text: 'Le fisse tornano da sole ogni mese' },
    ],
  },
  {
    title: 'Spostare ed eliminare', sub: 'E tornare indietro',
    steps: [
      { target: 'input', text: 'Scrivi caffè 1,20 e premi invio', done: 'line', ifEmpty: true },
      { target: 'row', text: 'Tieni premuta una voce e trascinala', done: 'moved' },
      { target: 'row', text: 'Scorrila verso sinistra per eliminarla', done: 'removed' },
      { target: 'undo', text: 'Ci hai ripensato? Torna indietro', done: 'undone' },
    ],
  },
  {
    title: 'Calendario e bilancio', sub: 'Cercare, vedere i conti e condividerli',
    steps: [
      { target: 'month', text: 'Tocca il nome del mese', done: 'calendar' },
      { target: 'search', place: 'calendar', text: 'Qui cerchi in tutti i mesi' },
      { target: 'balance', place: 'calendar', text: 'Tocca Bilancio del mese', done: 'balance' },
      { target: 'share', place: 'calendar', text: 'In fondo, Condividi crea un PDF con tutte le voci' },
    ],
  },
  {
    title: 'Categorie', sub: 'Mettere insieme le voci',
    steps: [
      { target: 'input', text: 'Scrivi #regali e premi invio', done: 'title' },
      { target: 'input', text: 'Ora scrivi libro 12: va sotto Regali', done: 'tagged' },
      { target: 'header', text: 'Tocca il titolo per cambiargli nome o colore. La freccina lo chiude' },
    ],
  },
  {
    title: 'Saldo del conto', sub: 'Quanto resta a fine mese',
    steps: [
      { target: 'account', text: 'Tocca qui e scrivi quanto hai sul conto', done: 'account' },
      { target: 'account', text: 'Questo è quanto ti resta a fine mese' },
    ],
  },
];

/** Le lezioni che partono da sole, una per apertura. */
export const AUTO_LESSONS = 4;

/** Che lezione tocca all'apertura (null = nessuna). "saved" = quante ne ho già viste; chi ha già delle spese non ne vede. */
export function lessonAtOpening(saved: string | null, hasLines: boolean): { lesson: number | null; save: string } {
  const seen = saved === null ? (hasLines ? AUTO_LESSONS : 0) : Number(saved);
  if (!(seen < AUTO_LESSONS)) return { lesson: null, save: String(AUTO_LESSONS) };
  return { lesson: seen, save: String(seen + 1) };
}

// ---------- Il fumetto di adesso ----------

let steps: TourStep[] = [];
let current: { step: TourStep; last: boolean } | null = null;
const listeners = new Set<() => void>();
const show = () => {
  current = steps.length ? { step: steps[0], last: steps.length === 1 } : null;
  listeners.forEach((l) => l());
};

export function startLesson(n: number, empty: boolean) {
  steps = LESSONS[n].steps.filter((s) => !s.ifEmpty || empty);
  show();
}
export function nextStep() {
  steps = steps.slice(1);
  show();
}
export function endTour() {
  if (!steps.length) return;
  steps = [];
  show();
}
/** È successo questo: se era quello che chiedeva il fumetto, passo al prossimo. */
export function tourDid(...events: TourEvent[]) {
  if (current?.step.done && events.includes(current.step.done)) nextStep();
}
/** Calendario chiuso a metà lezione: finita. */
export function leaveCalendar() {
  if (current?.step.place === 'calendar') endTour();
}
export const tourActive = () => current !== null;

export const useTour = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => current);

// ---------- Dove sta il fumetto ----------

/** Il punto indicato, dentro un riquadro boxW × boxH. */
export interface Spot { x: number; y: number; w: number; h: number; boxW: number; boxH: number }
export const BUBBLE = { margin: 16, gap: 12, arrow: 14, height: 110 };

/**
 * Sotto il punto se c'è posto, se no sopra. Punto più giù dello schermo (o sotto la tastiera): in fondo, freccia in giù.
 * Punto che non si trova o già scorso via in alto: in fondo, senza freccia.
 */
export function bubbleAt(s: Spot | null, keyboard: number): { box: { top: number } | { bottom: number }; arrow: 'up' | 'down' | null; arrowX: number } {
  const floor = { bottom: keyboard + 24 };
  if (!s || s.y + s.h <= 0) return { box: floor, arrow: null, arrowX: 0 };
  const { margin, gap, arrow, height } = BUBBLE;
  const middle = s.x + Math.min(s.w, 120) / 2 - margin - arrow / 2;
  const arrowX = Math.min(s.boxW - 2 * margin - arrow - 14, Math.max(14, middle));
  const visible = s.boxH - keyboard;
  if (s.y + s.h > visible) return { box: floor, arrow: 'down', arrowX };
  if (s.y + s.h + gap + height < visible) return { box: { top: s.y + s.h + gap }, arrow: 'up', arrowX };
  return { box: { bottom: s.boxH - s.y + gap }, arrow: 'down', arrowX };
}

// ---------- I punti dello schermo da indicare ----------

interface Measurable { measureInWindow(cb: (x: number, y: number, w: number, h: number) => void): void }
const targets = new Map<TourTarget, () => Measurable | null | undefined>();
const refs = new Map<TourTarget, (r: Measurable | null) => void>();

export const setTourTarget = (name: TourTarget, get: () => Measurable | null | undefined) => void targets.set(name, get);
export const tourTarget = (name: TourTarget) => targets.get(name)?.() ?? null;
/** ref da mettere sull'elemento (sempre la stessa funzione per lo stesso nome). */
export function tourRef(name: TourTarget) {
  let ref = refs.get(name);
  if (!ref) {
    ref = (r) => (r ? targets.set(name, () => r) : targets.delete(name));
    refs.set(name, ref);
  }
  return ref;
}
