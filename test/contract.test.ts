import { describe, expect, it } from 'vitest';
import { parseStop } from '../src/core/parse';
import type { HassEntity } from '../src/core/ha-types';
import { V01, V01_KEYS, V1, V1_UNREAD } from './fixtures/contract';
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
    // Une clé v1 absente reste absente, pas `undefined` : l'objet garde sa forme v0.1.
    expect('trafficStatus' in data).toBe(false);
    expect('collect' in data).toBe(false);
    expect(data.departures).toHaveLength(3);
    expect(data.departures.every((d) => !('running' in d) && d.leave_at === null)).toBe(true);
    expect(data.lines).toHaveLength(3);
    expect(data.lines.every((l) => !('traffic_status' in l))).toBe(true);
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
    expect(data.collect).toEqual({
      interest: 'hot',
      reason: 'window',
      pollInterval: 60,
      freshness: 'fresh',
      dataAge: 30,
      nextPoll: '2026-12-12T09:00:30+00:00',
      sync: { mode: 'timed', until: '2026-12-12T11:00:00+00:00' },
    });
  });

  it.each([
    ['v0.1', V01],
    ['v1', V1],
  ])('les cartes rendent l’intégration %s', async (_name, attributes) => {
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

    // La vue réseau, sans arrêt configuré : la même lecture, groupée par mode.
    const network = await mountCard('idf-mobilite-network-card', {}, h);
    expect($$(network, '.tl .st').map((s) => s.textContent?.trim())).toEqual([
      'Interruption partielle',
      'Trafic normal',
      'Trafic normal',
    ]);
    expect($(network, '.summary')?.textContent?.trim()).toBe('1 ligne perturbée');

    const tile = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, h);
    // Le bus supprimé est sauté : le T9 puis le RER Z.
    expect($$(tile, '.nrow')).toHaveLength(2);
    expect(text(tile)).not.toContain('Supprimé');
  });

  it('la carte collecte rend v0.1 (mise à jour conseillée) et v1 (collecte)', async () => {
    const config = { device_id: ['dev_chatelet'], show_quota: false };
    const old = await mountCard('idf-mobilite-collect-card', config, hass(V01));
    expect($(old, '.cs-name')?.textContent).toBe('Gare Démo');
    expect($(old, '.cs-note')?.textContent).toBe(
      "Données de collecte non disponibles : mettez l'intégration à jour (v0.4.0 ou plus)"
    );
    const v1 = await mountCard('idf-mobilite-collect-card', config, hass(V1));
    expect($(v1, '.lvl.hot')?.textContent?.trim()).toBe('Niveau de collecte : Chaud');
    expect($$(v1, 'ul.facts li').map((li) => li.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Plage active',
      'relevé toutes les 1 min',
      "À jour, il y a moins d'une minute",
      'prochain relevé à 10:00',
    ]);
    expect($(v1, '.cs-note.sync')?.textContent).toBe("Synchronisation : jusqu'à 12:00");
    expect($(old, '.sync')).toBeNull();
  });

  // V1 sans les clés que les cartes de départ et de trafic ne lisent pas.
  const { walk, departures, ...stop } = V1;
  const bare: Record<string, unknown> = {
    ...Object.fromEntries(Object.entries(stop).filter(([k]) => !V1_UNREAD.stop.includes(k))),
    walk: Object.fromEntries(Object.entries(walk).filter(([k]) => !V1_UNREAD.walk.includes(k))),
    departures: departures.map((d) =>
      Object.fromEntries(Object.entries(d).filter(([k]) => !V1_UNREAD.departure.includes(k)))
    ),
  };

  it.each([
    ['idf-mobilite-board-card', { device_id: ['dev_chatelet'] }],
    ['idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }],
    ['idf-mobilite-next-card', { device_id: 'dev_chatelet' }],
    ['idf-mobilite-leave-card', { device_id: 'dev_chatelet' }],
    ['idf-mobilite-network-card', {}],
  ] as const)(
    'les clés publiées mais non lues ne changent rien au rendu de %s',
    async (tag, config) => {
      expect(bare).not.toHaveProperty('freshness');
      expect(bare).toHaveProperty('sync_mode', 'timed');
      expect(bare).toHaveProperty('walk.minutes', 7);
      const full = await mountCard(tag, config, hass(V1));
      const without = await mountCard(tag, config, hass(bare));
      expect(text(full)).not.toBe('');
      expect(full.shadowRoot?.innerHTML).toBe(without.shadowRoot?.innerHTML);
    }
  );

  // La forme réelle d'un arrêt en pause : synchronisation désactivée,
  // interrogation arrêtée, collecte suspendue. Un seul bandeau neutre, jamais
  // « Interrogation suspendue » en plus.
  it.each([
    ['idf-mobilite-board-card', { device_id: ['dev_chatelet'] }],
    ['idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }],
    ['idf-mobilite-next-card', { device_id: 'dev_chatelet' }],
    ['idf-mobilite-leave-card', { device_id: 'dev_chatelet' }],
    ['idf-mobilite-network-card', {}],
  ] as const)('synchronisation désactivée : un seul bandeau neutre sur %s', async (tag, config) => {
    const off = { ...V1, sync_mode: 'off', polling: false, interest: 'suspended' };
    const el = await mountCard(tag, config, hass(off));
    expect($$(el, '.sync-off').map((e) => e.textContent)).toEqual([
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données de 09:59)',
    ]);
    expect(text(el)).not.toContain('Interrogation suspendue');
    // Sans heure de relevé connue : le même bandeau, sans heure.
    const unknown = await mountCard(tag, config, hass({ ...off, last_update: null }));
    expect($$(unknown, '.sync-off').map((e) => e.textContent)).toEqual([
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés',
    ]);
    expect(text(unknown)).not.toContain('Interrogation suspendue');
  });

  it('la carte « Partir maintenant » rend v0.1 (sans trajet à pied) et v1', async () => {
    const old = await mountCard(
      'idf-mobilite-leave-card',
      { device_id: 'dev_chatelet' },
      hass(V01)
    );
    expect(text(old)).toContain("Trajet à pied non configuré dans l'intégration");
    expect($(old, '.lv-name')?.textContent).toBe('Gare Démo');
    expect($(old, '.target')).toBeNull();
    const v1 = await mountCard('idf-mobilite-leave-card', { device_id: 'dev_chatelet' }, hass(V1));
    // Le T9 est trop juste, le bus est supprimé : le RER Z, à partir dans 2 min.
    expect($(v1, '.count')?.textContent?.trim()).toBe('Partir dans 2 min');
    expect($(v1, '.lv-alert')?.textContent?.trim()).toBe('Il est temps de partir');
    expect($(v1, '.target.urgent')).not.toBeNull();
    expect($(v1, '.advised')?.textContent?.trim()).toBe('Heure de départ conseillée : 10:02');
    expect($(v1, '.lv-walk')?.textContent?.trim()).toBe('7 min à pied (550 m)');
    expect($(v1, '.trip .plat')?.textContent).toBe('Voie 2');
    expect($(v1, '.lstatus.warn')?.textContent?.trim()).toBe('Interruption partielle');
  });

  it('relit walk.margin et walk.warn_before, absents d’une marche plus ancienne', () => {
    expect(parseStop(entity(V1)).walk).toEqual({
      minutes: 7,
      distance_m: 550,
      margin: 2,
      warn_before: 5,
    });
    const old = parseStop(entity({ ...V01, walk: { minutes: 7, distance_m: 550 } })).walk;
    expect(old).toEqual({ minutes: 7, distance_m: 550 });
    expect(old !== null && 'warn_before' in old).toBe(false);
    const odd = parseStop(entity({ ...V01, walk: { minutes: 7, margin: 'x', warn_before: -1 } }));
    expect(odd.walk).toEqual({ minutes: 7, distance_m: null });
    expect(parseStop(entity({ ...V01, walk: { minutes: 7, warn_before: 0 } })).walk).toMatchObject({
      warn_before: 0,
    });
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
