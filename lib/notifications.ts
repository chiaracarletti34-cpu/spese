// Notifiche locali delle spese previste e fisse. Nessun server: le gestisce il telefono.
// Ogni volta che qualcosa cambia si ricalcolano tutte: è semplice e non lascia notifiche vecchie.
import * as Notifications from 'expo-notifications';
import { ensureSeries, getLines, getMeta, monthKey, setMeta } from '../db';
import { addMonths, monthOf } from './months';
import { parseReminderConfig, remindersFor, type ReminderConfig } from './reminders';

// Mostra la notifica anche se l'app è aperta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const getReminderConfig = (): ReminderConfig => parseReminderConfig(getMeta('reminder'));

export function setReminderConfig(c: ReminderConfig) {
  setMeta('reminder', JSON.stringify(c));
  rescheduleAll();
}

/** Chiede il permesso solo quando c'è davvero qualcosa da notificare. */
async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function reschedule() {
  const now = new Date();
  const months = [0, 1, 2].map((n) => addMonths(monthOf(now), n));
  ensureSeries(monthKey(months[2]));
  const plans = remindersFor(
    months.map((view) => ({ view, lines: getLines(monthKey(view)) })),
    getReminderConfig(),
    now,
  );
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (plans.length === 0 || !(await ensurePermission())) return;
  for (const p of plans) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Spese', body: p.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/** Riprogramma tutte le notifiche (una alla volta: due chiamate di fila non si accavallano). */
export function rescheduleAll() {
  queue = queue.then(reschedule).catch(() => {
    // notifiche non disponibili: l'app funziona lo stesso
  });
}
