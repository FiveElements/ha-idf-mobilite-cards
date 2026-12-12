import { describe, expect, it } from 'vitest';
import { parseStop } from '../src/core/parse';
import type { HassEntity } from '../src/core/ha-types';
import { V01, V01_KEYS, V1 } from './fixtures/contract';
import { makeHass } from './fixtures/hass';
import { $, $$, mountCard, text } from './fixtures/mount';

/**
 * Le contrat d'attributs avec l'intégration : la forme v1 n'ajoute que des
 * clés à la v0.1, et les cartes lisent les deux. Une carte récente face à une
 * intégration ancienne doit rendre exactement ce qu'elle rendait avant.
 */
const A = 'sensor.gare_demo_prochain_depart';
const hass = (attributes: Record<string, unknown>) =>
  makeHass([{ entity_id: A, device: 'dev_chatelet', attributes }]);
const entity = (attributes: Record<string, unknown>): HassEntity => ({
  entity_id: A,
  state: '2026-12-12T09:02:30+00:00',
  attributes,
  last_changed: '',
  last_updated: '',
});

describe('contrat d’attributs', () => {
  it('v1 garde toutes les clés de v0.1 (ajouts seulement)', () => {
    for (const key of V01_KEYS.stop) expect(V1, key).toHaveProperty(key);
    for (const d of V1.departures) {
      for (const key of V01_KEYS.departure) expect(d, key).toHaveProperty(key);
    }
    for (const m of V1.messages) {
      for (const key of V01_KEYS.message) expect(m, key).toHaveProperty(key);
    }
    for (const l of V1.lines) {
      for (const key of V01_KEYS.line) expect(l, key).toHaveProperty(key);
    }
  });

  it('relit v0.1 sans clé v1 : les replis jouent', () => {
    const data = parseStop(entity(V01));
    expect(data).toMatchObject({ contractVersion: null, polling: true, walk: null });
    expect(data.trafficStatus).toBeUndefined();
    expect(data.departures.every((d) => d.running === undefined && d.leave_at === null)).toBe(true);
    expect(data.lines.every((l) => l.traffic_status === undefined)).toBe(true);
    expect(data.messages[0]).toMatchObject({ category: null, scope: null });
  });

  it('relit v1', () => {
    const data = parseStop(entity(V1));
    expect(data).toMatchObject({
      contractVersion: 1,
      trafficStatus: 'stop',
      polling: true,
      walk: { minutes: 7, distance_m: 550 },
    });
    expect(data.departures.map((d) => d.running)).toEqual([true, false, true]);
    expect(data.lines.map((l) => l.traffic_status)).toEqual(['ok', 'ok', 'stop']);
    expect(data.messages[0]).toMatchObject({ category: 'interrupted', scope: 'line' });
  });

  it.each([
    ['v0.1', V01],
    ['v1', V1],
  ])('les trois cartes rendent l’intégration %s', async (_name, attributes) => {
    const h = hass(attributes);
    const board = await mountCard('idf-mobilite-board-card', { device_id: ['dev_chatelet'] }, h);
    expect($$(board, '.row').map((r) => r.querySelector('.dest')?.textContent)).toEqual([
      'Porte Démo',
      'Porte Démo',
      'Porte Démo',
    ]);
    expect($(board, '.row.cancelled')).not.toBeNull();
    // Comme la carte trafic : le RER Z roule encore, l'interruption est partielle.
    expect($(board, '.banner.warn')).not.toBeNull();
    expect($(board, '.mission')?.textContent).toBe('ZOZO');

    const traffic = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'] },
      h
    );
    // Le RER Z est interrompu, mais un train suivi en temps réel roule encore
    // à l'arrêt : « Interruption partielle ».
    expect($$(traffic, '.st').map((s) => s.textContent?.trim())).toEqual([
      'Interruption partielle',
      'Trafic normal',
      'Trafic normal',
    ]);

    const tile = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, h);
    // Le bus supprimé est sauté : le T9 puis le RER Z.
    expect($$(tile, '.nrow')).toHaveLength(2);
    expect(text(tile)).not.toContain('Supprimé');
  });

  it('v1 seulement : marche, « Partir dans » et heure trop juste', async () => {
    const old = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, hass(V01));
    expect($(old, '.leave')).toBeNull();
    expect($(old, '.nrow')).not.toBeNull();
    const tile = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, hass(V1));
    expect($(tile, '.leave')?.textContent?.trim()).toBe('Partir dans 2 min');
    const board = await mountCard(
      'idf-mobilite-board-card',
      { device_id: ['dev_chatelet'] },
      hass(V1)
    );
    expect($(board, '.walk')?.textContent).toBe('7 min à pied (550 m)');
    expect($(board, '.tc.late')).not.toBeNull();
  });
});
