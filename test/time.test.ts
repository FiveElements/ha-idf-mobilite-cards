import { describe, expect, it } from 'vitest';
import { delayOf, formatClock, minutesUntil, resolveTimeZone, timeLabel } from '../src/core/time';
import { parseDeparture } from '../src/core/parse';
import { NOW, dep, inMinutes } from './fixtures/data';

const TZ = 'Europe/Paris';
const label = (raw: Record<string, unknown>) => timeLabel(parseDeparture(raw), NOW, TZ);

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

  it("« À l'approche » à moins d'une minute", () => {
    expect(label(dep('rerB', 0))).toMatchObject({ kind: 'now', text: "À l'approche", blink: true });
    expect(label(dep('rerB', -2)).text).toBe("À l'approche");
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
});
