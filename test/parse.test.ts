import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseDeparture, parseMessage, parseStop } from '../src/core/parse';
import type { HassEntity } from '../src/core/ha-types';
import { dep, msg, stopAttributes } from './fixtures/data';

const entity = (attributes: unknown): HassEntity => ({
  entity_id: 'sensor.arret_demo_prochain_depart',
  state: 'unknown',
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- le test fournit exprès des attributs de forme arbitraire, ce que le type interdit.
  attributes: attributes as Record<string, unknown>,
  last_changed: '',
  last_updated: '',
});

describe('relecture des attributs', () => {
  it('relit un départ complet sans le déformer', () => {
    const raw = dep('rerB', 4, {
      delay: 3,
      aimed: '2026-12-12T09:01:00Z',
      platform: '2',
      mission: 'ZEUS',
    });
    expect(parseDeparture(raw)).toEqual(raw);
  });

  it('relit un message complet sans le déformer', () => {
    const raw = msg(['t3a'], { effect: 'NO_SERVICE', valid_until: '2026-12-13T00:00:00Z' });
    expect(parseMessage(raw)).toEqual(raw);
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
    expect(parseStop(entity(undefined))).toEqual({
      stopName: '',
      commune: '',
      departures: [],
      messages: [],
      lines: [],
      lastUpdate: null,
      errors: [],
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
