import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  parseDeparture,
  parseMessage,
  parseQuota,
  parseRequests,
  parseStop,
} from '../src/core/parse';
import type { HassEntity } from '../src/core/ha-types';
import { dep, msg, stopAttributes } from './fixtures/data';

/** Une ligne synthétique (« Gare Démo »). */
const msgLine = { line_id: 'C09001', line_name: 'Bus démo', line_label: '901', mode: 'bus' };

const entity = (attributes: unknown): HassEntity => ({
  entity_id: 'sensor.arret_demo_prochain_depart',
  state: 'unknown',
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- le test fournit exprès des attributs de forme arbitraire, ce que le type interdit.
  attributes: attributes as Record<string, unknown>,
  last_changed: '',
  last_updated: '',
});

const status = (v: unknown) => parseStop(entity({ traffic_status: v })).trafficStatus;

describe('relecture des attributs', () => {
  it('relit un départ complet sans le déformer', () => {
    const raw = dep('rerB', 4, {
      delay: 3,
      aimed: '2026-12-12T09:01:00Z',
      platform: '2',
      mission: 'ZEUS',
    });
    // `leave_at` est une clé du contrat v1 : absente, elle vaut null ;
    // `running` absente reste absente, pour que le repli joue.
    const parsed = parseDeparture(raw);
    expect(parsed).toEqual({ ...raw, leave_at: null });
    expect('running' in parsed).toBe(false);
  });

  it('relit un message complet sans le déformer', () => {
    const raw = msg(['t3a'], { effect: 'NO_SERVICE', valid_until: '2026-12-13T00:00:00Z' });
    expect(parseMessage(raw)).toEqual({ ...raw, category: null, scope: null });
  });

  it('relit les clés du contrat v1 quand elles sont publiées', () => {
    const d = parseDeparture(
      dep('m14', 4, { running: false, leave_at: '2026-12-12T09:02:00Z', traffic_status: 'warn' })
    );
    expect(d).toMatchObject({
      running: false,
      leave_at: '2026-12-12T09:02:00Z',
      traffic_status: 'warn',
    });
    expect(parseMessage(msg(['t3a'], { category: 'equipment', scope: 'stop' }))).toMatchObject({
      category: 'equipment',
      scope: 'stop',
    });
    const data = parseStop(
      entity(
        stopAttributes({
          contract_version: 1,
          traffic_status: 'stop',
          polling: false,
          walk: { minutes: 6.6, distance_m: 550 },
        })
      )
    );
    expect(data).toMatchObject({
      contractVersion: 1,
      trafficStatus: 'stop',
      polling: false,
      walk: { minutes: 7, distance_m: 550 },
    });
  });

  it('ramène les états du capteur « État du trafic » aux clés des cartes', () => {
    expect(status('normal')).toBe('ok');
    expect(status('information')).toBe('info');
    expect(status('equipment')).toBe('info');
    expect(status('disrupted')).toBe('warn');
    expect(status('interrupted')).toBe('stop');
    expect(status('toString')).toBeUndefined();
    expect(status(3)).toBeUndefined();
  });

  it('ignore les valeurs v1 de travers', () => {
    const d = parseDeparture({ running: 'oui', leave_at: 12, traffic_status: 'rouge' });
    expect('running' in d).toBe(false);
    expect('traffic_status' in d).toBe(false);
    expect(d.leave_at).toBe('12');
    const data = parseStop(
      entity({ contract_version: '1', polling: 'non', walk: { minutes: -3, distance_m: 'x' } })
    );
    // Une marche publiée sans valeur utilisable reste un objet : « Temps de marche indisponible ».
    expect(data).toMatchObject({
      contractVersion: null,
      polling: true,
      walk: { minutes: null, distance_m: null },
    });
    expect('trafficStatus' in parseStop(entity({ traffic_status: 'rouge' }))).toBe(false);
    expect(parseStop(entity({ walk: [] })).walk).toBeNull();
    expect(parseStop(entity({ walk: null })).walk).toBeNull();
    expect(parseStop(entity({})).walk).toBeNull();
    expect(parseStop(entity({ walk: { minutes: null, distance_m: null } })).walk).toEqual({
      minutes: null,
      distance_m: null,
    });
    expect(parseStop(entity({ walk: { distance_m: 400 } })).walk).toEqual({
      minutes: null,
      distance_m: 400,
    });
  });

  it('remplit les champs manquants avec des replis', () => {
    const d = parseDeparture({});
    expect(d).toMatchObject({
      mode: 'bus',
      destination: '',
      expected: null,
      delay: null,
      realtime: false,
      at_stop: false,
    });
    expect(parseMessage({ lines: [1, 'C1'] })).toMatchObject({
      severity: 'information',
      lines: ['C1'],
      effect: null,
    });
  });

  it('écarte les éléments de liste qui ne sont pas des objets', () => {
    const data = parseStop(
      entity(
        stopAttributes({ departures: [null, 3, 'x', dep('m14', 2)], messages: 'pas une liste' })
      )
    );
    expect(data.departures).toHaveLength(1);
    expect(data.messages).toEqual([]);
  });

  it('accepte une entité sans aucun attribut', () => {
    // `toStrictEqual` : une clé v1 absente doit rester absente, pas valoir
    // `undefined` (`toEqual` ne verrait pas la différence).
    const data = parseStop(entity(undefined));
    expect('trafficStatus' in data).toBe(false);
    expect(data).toStrictEqual({
      stopName: '',
      commune: '',
      departures: [],
      messages: [],
      lines: [],
      lastUpdate: null,
      errors: [],
      contractVersion: null,
      polling: true,
      walk: null,
    });
  });

  it('ne lève jamais, quelle que soit la forme des attributs', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const data = parseStop(
          entity({ departures: raw, messages: raw, lines: raw, stop_name: raw })
        );
        expect(Array.isArray(data.departures)).toBe(true);
      })
    );
    fc.assert(
      fc.property(fc.dictionary(fc.string(), fc.anything()), (raw) => {
        const d = parseDeparture(raw);
        expect(typeof d.destination).toBe('string');
        expect(typeof d.realtime).toBe('boolean');
      })
    );
  });
});

describe('relecture de la collecte et du quota', () => {
  it('la collecte n’existe que si l’intégration publie interest', () => {
    expect('collect' in parseStop(entity(stopAttributes()))).toBe(false);
    const data = parseStop(
      entity({
        interest: null,
        interest_reason: 7,
        poll_interval: -5,
        freshness: 'x',
        data_age: '30',
      })
    );
    // Toute valeur illisible prend sa valeur neutre ; une fraîcheur inconnue reste absente.
    expect(data.collect).toEqual({
      interest: null,
      reason: '7',
      pollInterval: null,
      dataAge: null,
      nextPoll: null,
    });
  });

  it('la synchronisation (v0.5.0) : liste fermée, date valide ou null', () => {
    const base = { interest: 'hot', interest_reason: 'sync' };
    // Forme v0.4 : sans sync_mode, la collecte garde exactement sa forme.
    expect(
      parseStop(entity({ ...base, sync_until: '2026-12-12T11:00:00+00:00' })).collect
    ).toStrictEqual({
      interest: 'hot',
      reason: 'sync',
      pollInterval: null,
      dataAge: null,
      nextPoll: null,
    });
    const until = '2026-12-13T08:00:00+00:00';
    expect(
      parseStop(entity({ ...base, sync_mode: 'timed', sync_until: until })).collect?.sync
    ).toEqual({
      mode: 'timed',
      until,
    });
    expect(parseStop(entity({ ...base, sync_mode: 'on', sync_until: null })).collect?.sync).toEqual(
      {
        mode: 'on',
        until: null,
      }
    );
    for (const bad of ['demain', 42, '', {}]) {
      expect(
        parseStop(entity({ ...base, sync_mode: 'timed', sync_until: bad })).collect?.sync,
        JSON.stringify(bad)
      ).toEqual({ mode: 'timed', until: null });
    }
    // Une valeur hors de la liste fermée est ignorée : la clé reste absente.
    const odd = parseStop(entity({ ...base, sync_mode: 'auto', sync_until: until })).collect;
    expect(odd?.reason).toBe('sync');
    expect(odd && 'sync' in odd).toBe(false);
  });

  it('relit un capteur de quota et les compteurs, avec repli', () => {
    const quota = { ...entity({ limit_day: 20000, planned_per_day: 'beaucoup' }), state: '1234' };
    expect(parseQuota(quota)).toEqual({
      remaining: 1234,
      limitDay: 20000,
      plannedPerDay: null,
      blockedUntil: null,
    });
    for (const state of ['unknown', 'unavailable', '', '-3']) {
      expect(parseQuota({ ...quota, state }).remaining, state).toBeNull();
    }
    expect(parseQuota(undefined)).toEqual({
      remaining: null,
      limitDay: null,
      plannedPerDay: null,
      blockedUntil: null,
    });
    expect(parseQuota(entity('pas un objet')).limitDay).toBeNull();
    const saved = { ...entity({ saved_percent: 61.8 }), state: '2000' };
    expect(parseRequests({ ...entity({}), state: '42' }, saved)).toEqual({
      today: 42,
      savedPercent: 61.8,
    });
    expect(parseRequests(undefined, undefined)).toEqual({ today: null, savedPercent: null });
  });
});

describe('contrat à venir : état inconnu et interrogation système', () => {
  it('traffic_status nul devient « unknown », absent reste absent', () => {
    const nul = parseStop(
      entity(
        stopAttributes({ traffic_status: null, lines: [{ ...msgLine, traffic_status: null }] })
      )
    );
    expect(nul.trafficStatus).toBe('unknown');
    expect(nul.lines[0]?.traffic_status).toBe('unknown');
    const absent = parseStop(entity(stopAttributes({ lines: [msgLine] })));
    expect('trafficStatus' in absent).toBe(false);
    expect(absent.lines[0] && 'traffic_status' in absent.lines[0]).toBe(false);
    expect(absent.lines[0]?.line_id).toBe('C09001');
  });

  it('system_polling : un booléen lu en option', () => {
    expect(parseStop(entity(stopAttributes({ system_polling: false }))).systemPolling).toBe(false);
    expect(parseStop(entity(stopAttributes({ system_polling: true }))).systemPolling).toBe(true);
    const absent = parseStop(entity(stopAttributes({ system_polling: 'non' })));
    expect('systemPolling' in absent).toBe(false);
    expect(absent.stopName).toBe('Châtelet - Les Halles');
  });
});
