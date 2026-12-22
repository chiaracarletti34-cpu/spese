// Due richieste insieme sulla stessa riga devono lasciare un avviso solo.
import { expect, jest, test } from '@jest/globals';

function mockIn(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const mockScheduled = new Set<string>();
let mockNext = 0;
const mockLine = {
  id: 1, raw: 'palestra 29', kind: 'expense', description: 'palestra', amountCents: 2900, isEstimate: false, rangeCents: null,
  date: mockIn(30), tag: null, status: 'planned', notificationId: null as string | null, createdAt: '2026-12-22T10:00:00.000Z',
  inForecast: true, recurringId: null, style: '', reminder: null, checkbox: null,
};
let mockExists = true;

jest.mock('expo-notifications', () => ({
  setNotificationHandler: () => {},
  setNotificationChannelAsync: async () => {},
  getPermissionsAsync: async () => ({ granted: true, status: 'granted' }),
  requestPermissionsAsync: async () => ({ granted: true, status: 'granted' }),
  scheduleNotificationAsync: async () => {
    await new Promise((r) => setTimeout(r, 5));
    const id = `n${++mockNext}`;
    mockScheduled.add(id);
    return id;
  },
  cancelScheduledNotificationAsync: async (id: string) => void mockScheduled.delete(id),
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
}));
jest.mock('../../db', () => ({
  getLine: () => (mockExists ? { ...mockLine } : null),
  setNotificationId: (_: number, id: string | null) => {
    mockLine.notificationId = id;
  },
  getSetting: () => null,
  setSetting: () => {},
  listMovements: () => [],
  ruleDay: () => null,
  getRuleReminder: () => null,
}));

import { syncReminder } from '../notifications';

test('stessa riga chiesta tre volte insieme: un avviso solo', async () => {
  await syncReminder(1);
  const one = mockScheduled.size;
  expect(one).toBeGreaterThan(0);
  await Promise.all([syncReminder(1), syncReminder(1), syncReminder(1)]);
  expect(mockScheduled.size).toBe(one);
});

test('tra più di un anno: ancora nessun avviso, si programma più avanti', async () => {
  const near = mockLine.date;
  mockLine.date = mockIn(500);
  await syncReminder(1);
  expect(mockScheduled.size).toBe(0);
  mockLine.date = near;
  await syncReminder(1);
  expect(mockScheduled.size).toBeGreaterThan(0);
});

test('cancellata mentre la programmo: nessun avviso resta', async () => {
  const p = syncReminder(1);
  setTimeout(() => (mockExists = false), 2);
  await p;
  expect(mockScheduled.size).toBe(0);
});
