import { describe, expect, it } from 'vitest';
import {
  STALE_AFTER_MS,
  boardRows,
  clampInt,
  failedQuays,
  filterDepartures,
  isStale,
  paused,
  pollingSuspended,
  showsStale,
  staleDeparture,
  syncOff,
  upcoming,
} from '../src/core/departures';
import { parseDeparture, parseStop } from '../src/core/parse';
import { NOW, dep, stopAttributes } from './fixtures/data';

const deps = [
  dep('rerB', 2, { destination: 'Saint-Rémy-lès-Chevreuse', platform: '1' }),
  dep('rerB', 4, { destination: 'Aéroport CDG 2', platform: '2' }),
  dep('rerB', 6, { destination: 'Saint-Rémy-lès-Chevreuse', platform: '1' }),
  dep('rerB', 9, { destination: 'Saint-Rémy-lès-Chevreuse', platform: '3' }),
  dep('m14', 3, { destination: 'Olympiades' }),
].map(parseDeparture);

const unknown = (ref: string, minutes: number) =>
  parseDeparture(dep('bus', minutes, { line_id: '', line_ref: ref, destination: 'Gare Démo' }));

describe('regroupement du tableau', () => {
  it('groupe par ligne + destination, dans l’ordre du premier passage', () => {
    const rows = boardRows(deps, 'grouped', 8, 2);
    expect(rows.map((r) => r.first.destination)).toEqual([
      'Saint-Rémy-lès-Chevreuse',
      'Aéroport CDG 2',
      'Olympiades',
    ]);
    expect(rows[0]?.departures).toHaveLength(2);
    expect(rows[0]?.platforms).toBe('1');
  });

  it('joint les voies distinctes des horaires affichés', () => {
    expect(boardRows(deps, 'grouped', 8, 3)[0]?.platforms).toBe('1/3');
  });

  it('borne le nombre de rangées', () => {
    expect(boardRows(deps, 'grouped', 2, 2)).toHaveLength(2);
    expect(boardRows(deps, 'list', 3, 2)).toHaveLength(3);
  });

  it('en liste, une rangée par passage', () => {
    const rows = boardRows(deps, 'list', 10, 2);
    expect(rows).toHaveLength(5);
    expect(rows[4]?.platforms).toBe('');
  });

  it('clampInt borne et retombe sur le repli', () => {
    expect(clampInt(50, 1, 30, 8)).toBe(30);
    expect(clampInt(0, 1, 30, 8)).toBe(1);
    expect(clampInt('4', 1, 30, 8)).toBe(4);
    expect(clampInt(2.7, 1, 30, 8)).toBe(2);
    expect(clampInt('abc', 1, 30, 8)).toBe(8);
    expect(clampInt(undefined, 1, 30, 8)).toBe(8);
    // Number('') vaut 0 : une chaîne vide doit retomber sur le repli, pas le minimum.
    expect(clampInt('', 1, 30, 8)).toBe(8);
    expect(clampInt('  ', 1, 30, 8)).toBe(8);
  });

  it('ne fusionne pas deux lignes inconnues vers la même destination', () => {
    const rows = boardRows(
      [unknown('STIF:Line::X1:', 2), unknown('STIF:Line::X2:', 4)],
      'grouped',
      8,
      2
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.departures.length)).toEqual([1, 1]);
  });

  it('garde au moins un passage qui roule par rangée groupée', () => {
    const strike = [
      dep('rerB', 2, { status: 'cancelled' }),
      dep('rerB', 5, { status: 'cancelled' }),
      dep('rerB', 9, { status: 'cancelled' }),
      dep('rerB', 14),
    ].map(parseDeparture);
    const [row] = boardRows(strike, 'grouped', 8, 2);
    expect(row?.departures.map((d) => d.status)).toEqual(['cancelled', 'onTime']);
    // Rien ne roule : les supprimés restent affichés tels quels.
    const all = boardRows(strike.slice(0, 3), 'grouped', 8, 2);
    expect(all[0]?.departures.map((d) => d.status)).toEqual(['cancelled', 'cancelled']);
    // Un passage qui roule déjà affiché : rien ne change.
    expect(boardRows(deps, 'grouped', 8, 1)[0]?.departures).toHaveLength(1);
  });
});

describe('filtres de la tuile', () => {
  it('filtre par indice de ligne, avec ou sans le préfixe RER', () => {
    expect(filterDepartures(deps, 'B', undefined)).toHaveLength(4);
    expect(filterDepartures(deps, 'rer b', undefined)).toHaveLength(4);
    expect(filterDepartures(deps, 14, undefined)).toHaveLength(1);
  });

  it('ignore le préfixe Transilien comme le préfixe RER', () => {
    const l = [parseDeparture(dep('transilien', 3, { line_label: 'Transilien L' }))];
    expect(filterDepartures(l, 'L', undefined)).toHaveLength(1);
    expect(filterDepartures(l, 'transilien l', undefined)).toHaveLength(1);
  });

  it('filtre par nom ou identifiant de ligne', () => {
    expect(filterDepartures(deps, 'Métro 14', undefined)).toHaveLength(1);
    expect(filterDepartures(deps, 'C01384', undefined)).toHaveLength(1);
  });

  it('filtre par destination, sans tenir compte de la casse', () => {
    expect(filterDepartures(deps, undefined, 'rémy')).toHaveLength(3);
    expect(filterDepartures(deps, 'B', 'cdg')).toHaveLength(1);
  });

  it('sans filtre, rend tout ; filtre inconnu, rien', () => {
    expect(filterDepartures(deps, '', '')).toHaveLength(5);
    expect(filterDepartures(deps, 'T9', undefined)).toHaveLength(0);
  });
});

describe('passages à venir', () => {
  it('upcoming écarte les passages partis depuis plus d’une minute', () => {
    const list = [dep('m14', -2), dep('m14', -1), dep('m14', 4)].map(parseDeparture);
    expect(upcoming(list, NOW)).toEqual([list[1], list[2]]);
  });
});

const QUAY = 'STIF:StopPoint:Q:900001:';
const stop = (extra: Record<string, unknown>) =>
  parseStop({
    entity_id: 'sensor.arret_demo_prochain_depart',
    state: 'unknown',
    attributes: stopAttributes(extra),
    last_changed: '',
    last_updated: '',
  });

describe('horaires non actualisés', () => {
  it('failedQuays distingue un quai (deux-points) d’une ligne', () => {
    expect([...failedQuays([`${QUAY}: PrimError`, 'C09001: PrimError', 'n/a'])]).toEqual([QUAY]);
  });

  it('isStale : quai en échec ou relevé trop ancien', () => {
    expect(isStale(stop({ last_update: new Date(NOW).toISOString() }), NOW)).toBe(false);
    expect(isStale(stop({ errors: ['C09001: PrimError'] }), NOW)).toBe(false);
    expect(isStale(stop({ errors: [`${QUAY}: PrimError`] }), NOW)).toBe(true);
    const old = new Date(NOW - STALE_AFTER_MS - 1000).toISOString();
    expect(isStale(stop({ last_update: old }), NOW)).toBe(true);
    expect(isStale(stop({ last_update: 'n/a' }), NOW)).toBe(false);
  });

  it('pollingSuspended : sans minuterie, seulement si le relevé vieillit ou est inconnu', () => {
    const fresh = new Date(NOW).toISOString();
    const old = new Date(NOW - STALE_AFTER_MS - 1000).toISOString();
    expect(pollingSuspended(stop({ polling: true, last_update: old }), NOW)).toBe(false);
    expect(pollingSuspended(stop({ polling: false, last_update: fresh }), NOW)).toBe(false);
    expect(pollingSuspended(stop({ polling: false, last_update: old }), NOW)).toBe(true);
    expect(pollingSuspended(stop({ polling: false, last_update: null }), NOW)).toBe(true);
  });

  it('synchronisation désactivée : ni « interrogation suspendue » ni relevé simplement ancien', () => {
    const old = new Date(NOW - STALE_AFTER_MS - 1000).toISOString();
    const pause = { polling: false, interest: 'suspended', last_update: old };
    const off = stop({ ...pause, sync_mode: 'off' });
    expect(syncOff(off)).toBe(true);
    expect(pollingSuspended(off, NOW)).toBe(false);
    expect(paused(off, NOW)).toBe(true);
    expect(isStale(off, NOW)).toBe(true);
    expect(showsStale(off, NOW)).toBe(false);
    // Un vrai quai en échec reste signalé.
    expect(
      showsStale(stop({ ...pause, sync_mode: 'off', errors: [`${QUAY}: PrimError`] }), NOW)
    ).toBe(true);
    // Sans sync_mode (intégration < v0.5), ou en « on » / « timed » : comme avant.
    for (const extra of [{}, { sync_mode: 'on' }, { sync_mode: 'timed' }]) {
      const data = stop({ ...pause, ...extra });
      expect(syncOff(data)).toBe(false);
      expect(pollingSuspended(data, NOW)).toBe(true);
      expect(paused(data, NOW)).toBe(true);
      expect(showsStale(data, NOW)).toBe(true);
    }
    expect(paused(stop({}), NOW)).toBe(false);
  });

  it('staleDeparture ne marque que les passages du quai en échec', () => {
    const data = stop({ errors: [`${QUAY}: PrimError`] });
    const stale = staleDeparture(data, NOW);
    expect(stale(parseDeparture(dep('m14', 3, { stop_ref: QUAY })))).toBe(true);
    expect(stale(parseDeparture(dep('m14', 3)))).toBe(false);
  });
});
