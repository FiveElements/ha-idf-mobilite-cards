import { describe, expect, it } from 'vitest';
import {
  delayOf,
  formatClock,
  isExpired,
  isGone,
  isRunning,
  leaveLabel,
  minutesUntil,
  otherDay,
  resolveTimeZone,
  timeLabel,
} from '../src/core/time';
import { parseDeparture } from '../src/core/parse';
import { NOW, dep, inMinutes, leaveAt } from './fixtures/data';

const TZ = 'Europe/Paris';
const goneAt = (minutes: number, extra: Record<string, unknown> = {}) =>
  isGone(parseDeparture(dep('m14', minutes, extra)), NOW);
const label = (raw: Record<string, unknown>) => timeLabel(parseDeparture(raw), NOW, TZ);
const at = (leaveIn: number | null, extra: Record<string, unknown> = {}) =>
  leaveLabel(
    parseDeparture(
      dep('m14', 15, { leave_at: leaveIn === null ? null : leaveAt(leaveIn), ...extra })
    ),
    NOW
  );

describe('fuseau horaire', () => {
  it("'server' prend le fuseau de l'instance", () => {
    expect(
      resolveTimeZone({
        locale: { time_zone: 'server' },
        config: { time_zone: 'America/New_York' },
      })
    ).toBe('America/New_York');
  });
  it("'local' et l'absence prennent le fuseau du navigateur", () => {
    const browser = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(resolveTimeZone({ locale: { time_zone: 'local' } })).toBe(browser);
    expect(resolveTimeZone({})).toBe(browser);
  });
  it('une valeur inattendue mais valide est acceptée, une invalide est remplacée', () => {
    expect(resolveTimeZone({ locale: { time_zone: 'Asia/Tokyo' } })).toBe('Asia/Tokyo');
    const browser = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(resolveTimeZone({ locale: { time_zone: 'Pas/Un_Fuseau' } })).toBe(browser);
    expect(resolveTimeZone({ locale: { time_zone: 'server' }, config: {} })).toBe(browser);
  });
});

describe('formats de temps', () => {
  it('formatClock met en forme dans le fuseau, et rend vide une date illisible', () => {
    expect(formatClock(NOW, TZ)).toBe('10:00');
    expect(formatClock(new Date(NOW), 'UTC')).toBe('09:00');
    expect(formatClock('pas une date', TZ)).toBe('');
  });

  it('minutesUntil arrondit vers le bas et rend undefined si illisible', () => {
    expect(minutesUntil(inMinutes(5), NOW)).toBe(5);
    expect(minutesUntil(null, NOW)).toBeUndefined();
    expect(minutesUntil('n/a', NOW)).toBeUndefined();
  });

  it('affiche les minutes sous 60 min', () => {
    expect(label(dep('m14', 7))).toMatchObject({
      kind: 'minutes',
      text: '7',
      unit: 'min',
      theoretical: false,
      blink: false,
    });
  });

  it("affiche l'heure à partir de 60 min", () => {
    expect(label(dep('m14', 75))).toMatchObject({ kind: 'clock', text: '11:15' });
  });

  it('marque un horaire théorique', () => {
    expect(label(dep('bus', 7, { realtime: false })).theoretical).toBe(true);
    expect(label(dep('bus', 90, { realtime: false })).theoretical).toBe(true);
  });

  it('« À quai » si le véhicule est à l’arrêt ou arrivé, et clignote', () => {
    expect(label(dep('rerB', 3, { at_stop: true }))).toMatchObject({
      kind: 'now',
      text: 'À quai',
      blink: true,
    });
    expect(label(dep('rerB', 3, { status: 'arrived' })).text).toBe('À quai');
  });

  it("« À l'approche » de -1 à 0 minute, « Parti » au-delà", () => {
    expect(label(dep('rerB', 0))).toMatchObject({ kind: 'now', text: "À l'approche", blink: true });
    expect(label(dep('rerB', -1))).toMatchObject({ kind: 'now', text: "À l'approche" });
    expect(label(dep('rerB', -2))).toMatchObject({ kind: 'status', text: 'Parti', blink: false });
  });

  it("« À l'approche » garde l'aspect théorique sans suivi temps réel", () => {
    expect(label(dep('bus', 0, { realtime: false }))).toMatchObject({
      kind: 'now',
      theoretical: true,
    });
    expect(label(dep('bus', 0)).theoretical).toBe(false);
  });

  it('isGone : parti au-delà d’une minute dépassée, jamais sans horaire', () => {
    expect(goneAt(-1)).toBe(false);
    expect(goneAt(-2)).toBe(true);
    expect(goneAt(-2, { expected: null, aimed: inMinutes(3) })).toBe(false);
    expect(goneAt(0, { expected: null, aimed: null })).toBe(false);
  });

  it('isRunning écarte supprimé, parti, manqué et non desservi', () => {
    for (const status of ['cancelled', 'departed', 'missed', 'notExpected']) {
      expect(isRunning(parseDeparture(dep('m14', 5, { status }))), status).toBe(false);
    }
    expect(isRunning(parseDeparture(dep('m14', 5)))).toBe(true);
  });

  it('isRunning : la décision de l’intégration (running) prime sur le statut', () => {
    expect(isRunning(parseDeparture(dep('m14', 5, { running: false })))).toBe(false);
    expect(isRunning(parseDeparture(dep('m14', 5, { status: 'cancelled', running: true })))).toBe(
      true
    );
  });

  it('un passage que l’intégration dit non pris ne s’affiche pas comme un départ', () => {
    expect(label(dep('m14', 5, { running: false }))).toMatchObject({
      kind: 'status',
      text: 'Non desservi',
    });
  });

  it('un statut remplace l’horaire', () => {
    expect(label(dep('t3a', 5, { status: 'cancelled' }))).toMatchObject({
      kind: 'status',
      text: 'Supprimé',
    });
    expect(label(dep('t3a', 5, { status: 'departed' })).text).toBe('Parti');
    expect(label(dep('t3a', 5, { status: 'missed' })).text).toBe('Manqué');
    expect(label(dep('t3a', 5, { status: 'notExpected' })).text).toBe('Non desservi');
  });

  it("retombe sur l'horaire théorique, puis sur un tiret", () => {
    expect(label(dep('t3a', 5, { expected: null, aimed: inMinutes(12) })).text).toBe('12');
    expect(label(dep('t3a', 5, { expected: null }))).toMatchObject({ kind: 'unknown', text: '—' });
  });

  it('le retard ne s’affiche que s’il est positif, non supprimé et avec un horaire prévu', () => {
    const late = parseDeparture(dep('rerB', 8, { delay: 3, aimed: '2026-12-12T09:05:00Z' }));
    expect(delayOf(late, TZ)).toEqual({ minutes: 3, planned: '10:05' });
    expect(delayOf({ ...late, delay: 0 }, TZ)).toBeUndefined();
    expect(delayOf({ ...late, status: 'cancelled' }, TZ)).toBeUndefined();
    expect(delayOf({ ...late, aimed: null }, TZ)).toBeUndefined();
    expect(delayOf({ ...late, aimed: 'n/a' }, TZ)).toBeUndefined();
  });

  it('pas de pastille de retard à côté d’un passage qu’on ne prend plus, ni à quai', () => {
    const late = parseDeparture(dep('rerB', 8, { delay: 3, aimed: '2026-12-12T09:05:00Z' }));
    for (const status of ['departed', 'missed', 'notExpected', 'arrived']) {
      expect(delayOf({ ...late, status }, TZ), status).toBeUndefined();
    }
    expect(delayOf({ ...late, at_stop: true }, TZ)).toBeUndefined();
    expect(delayOf({ ...late, running: false }, TZ)).toBeUndefined();
  });

  it('leaveLabel : partir dans N min, maintenant, ou trop juste', () => {
    expect(at(6)).toEqual({ kind: 'in', minutes: 6 });
    expect(at(0)).toEqual({ kind: 'now', minutes: 0 });
    expect(at(-1)).toEqual({ kind: 'now', minutes: 0 });
    expect(at(-3)).toEqual({ kind: 'late', minutes: -3 });
    expect(at(null)).toBeUndefined();
    expect(at(6, { status: 'cancelled' })).toBeUndefined();
    expect(at(6, { leave_at: 'n/a' })).toBeUndefined();
  });
});

/** Le libellé de départ à pied d'un passage dont `leave_at` est à `ms` de NOW. */
const leaveInMs = (ms: number) =>
  leaveLabel(parseDeparture(dep('m14', 15, { leave_at: new Date(NOW + ms).toISOString() })), NOW);
/** Un message réduit à sa fin de validité. */
const until = (valid_until: string | null) => ({ valid_until });

describe('arrondis et dates', () => {
  it('leaveLabel arrondit vers le haut, comme l’intégration', () => {
    expect(leaveInMs(30_000)).toEqual({ kind: 'in', minutes: 1 });
    expect(leaveInMs(60_000)).toEqual({ kind: 'in', minutes: 1 });
    expect(leaveInMs(61_000)).toEqual({ kind: 'in', minutes: 2 });
    expect(leaveInMs(0)).toEqual({ kind: 'now', minutes: 0 });
    expect(leaveInMs(-59_000)).toEqual({ kind: 'now', minutes: 0 });
    expect(leaveInMs(-61_000)).toEqual({ kind: 'late', minutes: -2 });
  });

  it('isExpired : valid_until passé seulement', () => {
    expect(isExpired(until('2026-12-12T08:59:00+00:00'), NOW)).toBe(true);
    expect(isExpired(until('2026-12-12T09:01:00+00:00'), NOW)).toBe(false);
    expect(isExpired(until(null), NOW)).toBe(false);
    expect(isExpired(until('illisible'), NOW)).toBe(false);
  });

  it('otherDay : le jour seulement si ce n’est pas aujourd’hui', () => {
    expect(otherDay('2026-12-11T17:00:00+00:00', NOW, TZ)).toBe('11/12');
    expect(otherDay('2026-12-12T07:00:00+00:00', NOW, TZ)).toBe('');
    // 23:30 UTC le 11 : déjà le 12 à Paris.
    expect(otherDay('2026-12-11T23:30:00+00:00', NOW, TZ)).toBe('');
    expect(otherDay('illisible', NOW, TZ)).toBe('');
  });
});
