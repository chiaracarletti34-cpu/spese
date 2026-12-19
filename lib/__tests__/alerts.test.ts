import { describe, test, expect } from '@jest/globals';
import { ALERT_OPTIONS, alertLabel, defaultAlerts, parseLineAlerts } from '../alerts';
import { remindersFor } from '../reminder';
import { parseLine } from '../parser';

const line = { kind: 'expense' as const, description: 'dentista', amountCents: 8000, isEstimate: false, rangeCents: null, date: '2027-01-10', status: 'planned' as const };
const now = new Date(2026, 11, 19, 12);
const cfg = { days: [1], hour: 9, before: 1440 };

describe('avvisi come in Calendario', () => {
  test('etichette', () => {
    expect(alertLabel(0)).toBe("All'ora della spesa");
    expect(alertLabel(10)).toBe('10 minuti prima');
    expect(alertLabel(60)).toBe('1 ora prima');
    expect(alertLabel(120)).toBe('2 ore prima');
    expect(alertLabel(1440)).toBe('1 giorno prima');
    expect(alertLabel(10080)).toBe('1 settimana prima');
    expect(ALERT_OPTIONS).toContain(120);
  });
  test('automatico', () => {
    expect(defaultAlerts(cfg)).toEqual([1440]);
    expect(defaultAlerts({ ...cfg, before: null })).toEqual([]);
  });
  test('con l ora: 1 ora prima e 10 minuti prima', () => {
    const r = remindersFor(line, now, cfg, { time: '15:30', alerts: [60, 10] });
    expect(r.map((x) => [x.at.getDate(), x.at.getHours(), x.at.getMinutes()])).toEqual([[10, 14, 30], [10, 15, 20]]);
    expect(r[0].body).toBe('Tra 1 ora: dentista – 80,00 €');
    expect(r[1].body).toBe('Tra 10 minuti: dentista – 80,00 €');
  });
  test('senza ora: conta alle 9; 2 ore prima = alle 7 del giorno', () => {
    const r = remindersFor(line, now, cfg, { time: null, alerts: [120] });
    expect([r[0].at.getDate(), r[0].at.getHours()]).toEqual([10, 7]);
    expect(r[0].body).toBe('Oggi: dentista – 80,00 €');
  });
  test('automatico: il giorno prima alle 9', () => {
    const r = remindersFor(line, now, cfg, null);
    expect([r[0].at.getDate(), r[0].at.getHours()]).toEqual([9, 9]);
    expect(r[0].body).toBe('Domani: dentista – 80,00 €');
  });
  test('nessun avviso', () => {
    expect(remindersFor(line, now, cfg, { time: null, alerts: [] })).toEqual([]);
  });
  test('formati vecchi', () => {
    expect(parseLineAlerts('{"days":[1],"hour":18}')).toEqual({ time: null, alerts: [1440], v: 2 });
    expect(parseLineAlerts('{"time":null,"alerts":[900]}')).toEqual({ time: null, alerts: [1440], v: 2 });
    expect(parseLineAlerts('{"time":"15:00","alerts":[60],"v":2}')).toEqual({ time: '15:00', alerts: [60], v: 2 });
  });
  test('ora scritta nel testo', () => {
    const p = parseLine('bollo 120 domani alle 15', new Date(2026, 11, 19));
    expect(p.time).toBe('15:00');
  });
});
