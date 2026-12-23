// Notifiche locali programmate. Nessun server: le gestisce il telefono.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getLine, getRuleReminder, listMovements, ruleDay, setNotificationId, type Line } from '../db';
import { balanceAt } from './balance';
import { isoDate } from './dates';
import { daysLabel, remindersFor } from './reminder';
import { parseLineAlerts } from './alerts';
import { getReminderConfig } from './settings';

const CHANNEL = 'previste';

// Mostra la notifica anche se l'app è aperta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let channelReady = false;
let deniedThisSession = false;

/** Chiede il permesso solo quando serve davvero (la prima spesa futura). */
async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'android' && !channelReady) {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Spese previste',
      importance: Notifications.AndroidImportance.HIGH,
    });
    channelReady = true;
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

// Una riga può avere più notifiche (giorno prima + giorno stesso): gli id sono salvati separati da virgola.
async function cancel(ids: string | null) {
  if (!ids) return;
  for (const id of ids.split(',')) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // già consegnata o inesistente: niente da fare
    }
  }
}

export type SyncResult = 'scheduled' | 'none' | 'denied';

/**
 * Allinea la notifica di una riga al suo stato attuale: cancella la vecchia e, se serve, ne programma una nuova.
 * Da chiamare dopo ogni inserimento, modifica, "fatta" o ripristino.
 */
let queue: Promise<unknown> = Promise.resolve();

/** Una riga alla volta: due richieste insieme sulla stessa riga programmerebbero l'avviso due volte. */
export function syncReminder(lineId: number): Promise<SyncResult> {
  const run = queue.then(() => syncOne(lineId));
  queue = run.catch(() => {});
  return run;
}

async function syncOne(lineId: number): Promise<SyncResult> {
  const line = getLine(lineId);
  if (!line) return 'none';
  await cancel(line.notificationId);

  // Una voce tolta dai conti (prevista o fissa) non ha notifiche.
  // Fissa senza data (s.d.): nessun giorno, quindi nessuna notifica.
  const noDay = line.recurringId !== null && ruleDay(line.recurringId) === 0;
  // Oltre un anno: la programmo più avanti (a ogni apertura si riallineano), il telefono ne tiene un numero limitato.
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() + 1);
  const plans = line.inForecast && !noDay && line.date <= isoDate(limit) ? remindersFor(
    line,
    new Date(),
    getReminderConfig(),
    // avvisi della riga, poi quelli della fissa; altrimenti quelli generali
    parseLineAlerts(line.reminder, getReminderConfig().hour) ??
      (line.recurringId !== null ? parseLineAlerts(getRuleReminder(line.recurringId), getReminderConfig().hour) : null),
    // saldo del conto a fine giornata (con le previste): "poi ti restano …"; null se il saldo non è impostato
    line.kind === 'expense' ? balanceAt(listMovements(), line.date, true)?.value ?? null : null,
  ) : [];
  if (plans.length === 0) {
    if (line.notificationId) setNotificationId(line.id, null);
    return 'none';
  }
  if (!(await ensurePermission())) {
    setNotificationId(line.id, null);
    if (deniedThisSession) return 'none';
    deniedThisSession = true;
    return 'denied';
  }
  const title = line.kind === 'income' ? 'Entrata prevista' : line.recurringId !== null ? 'Spesa fissa' : 'Spesa prevista';
  const ids: string[] = [];
  for (const plan of plans) {
    ids.push(await Notifications.scheduleNotificationAsync({
      content: { title, body: plan.body, data: { lineId: line.id, date: line.date, at: plan.at.toISOString() } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: plan.at,
        ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}),
      },
    }));
  }
  if (!getLine(line.id)) {
    // cancellata nel frattempo: niente avvisi per una riga che non c'è più
    await cancel(ids.join(','));
    return 'none';
  }
  setNotificationId(line.id, ids.join(','));
  return 'scheduled';
}

/** Per l'eliminazione: la riga non c'è più nel database, quindi passo direttamente l'id della notifica. */
export const cancelReminder = (line: Line) => cancel(line.notificationId);

export interface OpenTarget { lineId: number; date: string }

const targetOf = (r: Notifications.NotificationResponse | null): OpenTarget | null => {
  const data = r?.notification.request.content.data as Partial<OpenTarget> | undefined;
  return data && typeof data.lineId === 'number' && typeof data.date === 'string'
    ? { lineId: data.lineId, date: data.date }
    : null;
};

/** Tocco su una notifica: sia ad app chiusa (ultima risposta) sia ad app aperta (listener). */
export function onReminderOpened(cb: (t: OpenTarget) => void): () => void {
  const first = targetOf(Notifications.getLastNotificationResponse());
  if (first) {
    cb(first);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const t = targetOf(r);
    if (t) cb(t);
  });
  return () => sub.remove();
}

export type PermissionState = 'granted' | 'undetermined' | 'denied';

/** Stato del permesso notifiche, senza chiedere niente. */
export async function permissionState(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Chiede il permesso (mostra la finestra di iOS) e riprogramma tutto se lo concede. */
export async function askPermission(): Promise<PermissionState> {
  const ok = await ensurePermission();
  return ok ? 'granted' : await permissionState();
}

/** "Prova notifiche": una notifica tra 5 secondi, per verificare che arrivino. */
export async function sendTestNotification(): Promise<'ok' | 'denied'> {
  if (!(await ensurePermission())) return 'denied';
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Spicci', body: notificationTestBody() },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}),
    },
  });
  return 'ok';
}

export interface ScheduledInfo { at: Date; title: string; body: string }

/** Notifiche già programmate sul telefono, dalla più vicina: per controllare che ci siano davvero. */
export async function listScheduled(): Promise<ScheduledInfo[]> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all
    .map((n) => {
      const at = (n.content.data as { at?: string } | undefined)?.at;
      return at ? { at: new Date(at), title: n.content.title ?? '', body: n.content.body ?? '' } : null;
    })
    .filter((x): x is ScheduledInfo => x !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** All'apertura: riprogramma le notifiche di tutte le previste future (anche quelle scritte con versioni vecchie). */
/** Toglie tutti gli avvisi programmati (prima di sostituire i dati con una copia). */
export function cancelAllReminders(): Promise<void> {
  const run = queue.then(() => Notifications.cancelAllScheduledNotificationsAsync());
  queue = run.catch(() => {});
  return run;
}

export async function resyncAll(ids: number[]) {
  for (const id of ids) await syncReminder(id);
}

function notificationTestBody(): string {
  const c = getReminderConfig();
  if (c.days.length === 0) return 'Le notifiche funzionano, ma non hai scelto nessun giorno per i promemoria.';
  const when = [...c.days].sort((a, b) => b - a).map((d) => daysLabel(d).toLowerCase()).join(', ');
  return `Le notifiche funzionano. Ti avviserò ${when} alle ${String(c.hour).padStart(2, '0')}:00.`;
}
