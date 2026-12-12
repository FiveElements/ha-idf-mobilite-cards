import { describe, expect, it } from 'vitest';
import {
  COLLECT_DEFAULTS,
  IdfMobiliteCollectCard,
  ageLabel,
  intervalLabel,
  reasonLabel,
} from '../../src/cards/collect';
import type { HaFormSchema } from '../../src/core/ha-types';
import type { CollectInfo } from '../../src/core/types';
import { makeHass, type EntitySpec } from '../fixtures/hass';
import { NOW, stopAttributes } from '../fixtures/data';
import { $, $$, mountCard, text } from '../fixtures/mount';

/**
 * Données synthétiques : « Gare Démo », identifiants d'entité inventés. Les
 * nombres sont écrits à la française par Intl : espace fine insécable
 * (U+202F) entre les milliers.
 */
const A = 'sensor.gare_demo_prochain_depart';
const B = 'sensor.gare_demo_b_prochain_depart';
const QUOTA = 'sensor.api_prim_demo_quota_restant_departs';
const QUOTA_BULK = 'sensor.api_prim_demo_quota_restant_info_trafic';
const TODAY = 'sensor.api_prim_demo_requetes_aujourd_hui';
const SAVED = 'sensor.api_prim_demo_requetes_economisees';
const N = '\u202f';

/** Les attributs de collecte d'un arrêt relevé il y a 30 s, « chaud ». */
const collect = (extra: Record<string, unknown> = {}) =>
  stopAttributes({
    stop_name: 'Gare Démo',
    contract_version: 1,
    polling: true,
    next_poll: '2026-12-12T09:01:00+00:00',
    interest: 'hot',
    interest_reason: 'window',
    poll_interval: 60,
    freshness: 'fresh',
    data_age: 30,
    ...extra,
  });

const quota = (state: string, extra: Record<string, unknown> = {}): EntitySpec => ({
  entity_id: QUOTA,
  device: 'dev_api',
  translation_key: 'quota_stop_monitoring',
  state,
  attributes: {
    limit_day: 20000,
    used_today: 2000,
    limit_second: 5,
    remaining_second: 5,
    planned_per_day: 1500,
    stretch: 1,
    blocked_until: null,
    ...extra,
  },
});

const counters: EntitySpec[] = [
  {
    entity_id: TODAY,
    device: 'dev_api',
    translation_key: 'requests_today',
    state: '1234',
    attributes: { by_api: { stop_monitoring: 1200, disruptions_bulk: 34 }, by_reason: {} },
  },
  {
    entity_id: SAVED,
    device: 'dev_api',
    translation_key: 'requests_saved_today',
    state: '2000',
    attributes: { baseline: 3234, saved_percent: 61.8 },
  },
];

const hass = (attributes = collect(), api: EntitySpec[] = [quota('18000'), ...counters]) =>
  makeHass([{ entity_id: A, device: 'dev_chatelet', attributes }, ...api]);

const mount = (h = hass(), config: Record<string, unknown> = {}) =>
  mountCard('idf-mobilite-collect-card', { device_id: ['dev_chatelet'], ...config }, h);

const facts = (el: HTMLElement): string[] =>
  $$(el, 'ul.facts li').map((li) => (li.textContent ?? '').replace(/\s+/g, ' ').trim());

describe('carte collecte et quota', () => {
  it('un arrêt chaud : niveau, raison, intervalle, fraîcheur, âge et prochain relevé', async () => {
    const el = await mount();
    expect($(el, '.title')?.textContent).toBe('Collecte PRIM');
    expect($(el, '.cs-name')?.textContent).toBe('Gare Démo');
    const level = $(el, '.lvl.hot');
    // La couleur de la pastille est doublée d'un texte, lu avec son préfixe.
    expect(level?.textContent?.trim()).toBe('Niveau de collecte : Chaud');
    expect($(el, '.lvl .dot')?.getAttribute('aria-hidden')).toBe('true');
    expect(facts(el)).toEqual([
      'Plage active',
      'relevé toutes les 1 min',
      "À jour, il y a moins d'une minute",
      'prochain relevé à 10:01',
    ]);
  });

  it('le cas réel : interrogation automatique désactivée, sobrement', async () => {
    const el = await mount(
      hass(
        collect({
          interest: 'manual',
          interest_reason: 'manual',
          poll_interval: null,
          polling: false,
          next_poll: null,
          freshness: 'recent',
          data_age: 180,
          last_update: '2026-12-12T08:57:00+00:00',
        })
      )
    );
    expect($(el, '.lvl.manual')?.textContent?.trim()).toBe('Niveau de collecte : À la demande');
    expect($(el, '.cs-note.manual')?.textContent).toBe(
      "Interrogation automatique désactivée : l'arrêt n'est relevé qu'à la demande."
    );
    expect(facts(el)).toEqual(['Récent, il y a 3 min']);
    // Ce n'est pas une erreur : ni bandeau d'interrogation suspendue, ni problème.
    expect(text(el)).not.toContain('Interrogation suspendue');
    expect($(el, '.problem')).toBeNull();
  });

  it('synchronisation désactivée : une pause voulue, sobrement, sans alerte', async () => {
    const el = await mount(
      hass(
        collect({
          interest: 'suspended',
          interest_reason: 'sync_off',
          poll_interval: null,
          polling: false,
          next_poll: null,
          freshness: 'stale',
          data_age: 7200,
          last_update: '2026-12-12T07:00:00+00:00',
          sync_mode: 'off',
          sync_until: null,
        })
      )
    );
    expect($(el, '.lvl.suspended')?.textContent?.trim()).toBe('Niveau de collecte : Suspendu');
    expect($(el, '.cs-note.sync')?.textContent).toBe('Synchronisation : désactivée');
    // La ligne de synchronisation remplace la raison et l'intervalle, qui la répéteraient.
    expect(facts(el)).toEqual(['Périmé, il y a 2 h']);
    // Des données qui vieillissent sont attendues pendant une pause : pas d'alerte.
    expect($(el, '.facts .age')?.classList.contains('stale')).toBe(false);
    expect(text(el)).not.toContain('Interrogation suspendue');
    expect($(el, '.problem')).toBeNull();
  });

  it.each([
    ['on', null, 'Synchronisation : permanente'],
    ['timed', '2026-12-12T11:30:00+00:00', "Synchronisation : jusqu'à 12:30"],
    ['timed', '2026-12-13T08:00:00+00:00', "Synchronisation : jusqu'au 13/12 à 09:00"],
    ['timed', '2026-12-12T08:00:00+00:00', 'Synchronisation : expirée'],
    ['timed', '2026-12-12T09:00:00+00:00', 'Synchronisation : expirée'],
    ['timed', null, 'Synchronisation : pour une durée'],
  ])('synchronisation %s jusqu’à %s : « %s »', async (sync_mode, sync_until, label) => {
    const el = await mount(hass(collect({ interest_reason: 'sync', sync_mode, sync_until })));
    expect($(el, '.cs-note.sync')?.textContent).toBe(label);
    expect(facts(el)).toEqual([
      'Synchronisation active',
      'relevé toutes les 1 min',
      "À jour, il y a moins d'une minute",
      'prochain relevé à 10:01',
    ]);
  });

  it.each([
    ['on', null, 'Synchronisation : à la demande (relevés déclenchés par automatisation)'],
    ['timed', '2026-12-12T11:30:00+00:00', "Synchronisation : à la demande jusqu'à 12:30"],
    ['timed', '2026-12-13T08:00:00+00:00', "Synchronisation : à la demande jusqu'au 13/12 à 09:00"],
    ['timed', '2026-12-12T08:00:00+00:00', 'Synchronisation : expirée'],
    ['timed', null, 'Synchronisation : à la demande'],
  ])(
    'synchronisation %s sans interrogation système (%s) : une seule ligne « %s »',
    async (sync_mode, sync_until, label) => {
      const el = await mount(
        hass(
          collect({
            interest: 'manual',
            interest_reason: 'manual',
            poll_interval: null,
            polling: false,
            next_poll: null,
            freshness: 'recent',
            data_age: 180,
            last_update: '2026-12-12T08:57:00+00:00',
            sync_mode,
            sync_until,
          })
        )
      );
      expect($(el, '.cs-note.sync')?.textContent).toBe(label);
      // Une seule ligne : pas aussi « Interrogation automatique désactivée », qui semblerait la contredire.
      expect($(el, '.cs-note.manual')).toBeNull();
      expect(facts(el)).toEqual(['Récent, il y a 3 min']);
    }
  );

  it.each([
    ['sans sync_mode', {}],
    ['avec une valeur inconnue', { sync_mode: 'auto', sync_until: null }],
  ])('%s, pas de ligne de synchronisation', async (_name, extra) => {
    const el = await mount(hass(collect(extra)));
    expect($(el, '.lvl.hot')).not.toBeNull();
    expect(facts(el)).toHaveLength(4);
    expect($(el, '.sync')).toBeNull();
  });

  it.each([
    ['hot', 'Chaud'],
    ['warm', 'Tiède'],
    ['cold', 'Froid'],
    ['suspended', 'Suspendu'],
    ['manual', 'À la demande'],
  ])('le niveau %s s’écrit « %s »', async (interest, label) => {
    const el = await mount(hass(collect({ interest })));
    expect($(el, `.lvl.${interest}`)?.textContent?.trim()).toBe(`Niveau de collecte : ${label}`);
  });

  it.each([
    ['fresh', "À jour, il y a moins d'une minute"],
    ['recent', "Récent, il y a moins d'une minute"],
    ['stale', "Périmé, il y a moins d'une minute"],
    ['restored', "Repris au démarrage, il y a moins d'une minute"],
    ['none', 'Aucune donnée'],
  ])('la fraîcheur %s s’écrit « %s »', async (freshness, label) => {
    const el = await mount(hass(collect({ freshness })));
    expect($(el, '.facts .age')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(label);
    expect($(el, '.facts .age')?.classList.contains('stale')).toBe(freshness === 'stale');
  });

  it('une fraîcheur ou un niveau inconnus sont ignorés, une raison inconnue reste neutre', async () => {
    const el = await mount(
      hass(collect({ freshness: 'tiede', interest: 'brulant', interest_reason: 'meteo' }))
    );
    expect($(el, '.cs-name')?.textContent).toBe('Gare Démo');
    expect($(el, '.lvl')).toBeNull();
    expect(facts(el)).toEqual([
      'Autre raison',
      'relevé toutes les 1 min',
      "il y a moins d'une minute",
      'prochain relevé à 10:01',
    ]);
  });

  it('sans âge ni fraîcheur, la ligne d’âge disparaît', async () => {
    const el = await mount(
      hass(collect({ freshness: null, data_age: null, last_update: null, interest_reason: null }))
    );
    expect(facts(el)).toEqual(['relevé toutes les 1 min', 'prochain relevé à 10:01']);
  });

  it('intégration antérieure à v0.4.0 : message de mise à jour, sans casser', async () => {
    const el = await mount(hass(stopAttributes({ stop_name: 'Gare Démo' })));
    expect($(el, '.cs-note')?.textContent).toBe(
      "Données de collecte non disponibles : mettez l'intégration à jour (v0.4.0 ou plus)"
    );
    expect($(el, '.lvl')).toBeNull();
    // Le quota, lui, s'affiche toujours.
    expect($(el, '.qr .q-name')?.textContent).toBe('Départs');
  });

  it('quota : restant, limite et jauge lisible', async () => {
    const el = await mount();
    expect($(el, '.sec')?.textContent).toBe('Quota PRIM du jour');
    expect($(el, '.q-val')?.textContent?.trim()).toBe(`18${N}000 / 20${N}000`);
    const gauge = $(el, '.gauge');
    expect(gauge?.getAttribute('role')).toBe('meter');
    expect(gauge?.getAttribute('aria-label')).toBe('Quota restant : Départs');
    expect(gauge?.getAttribute('aria-valuemin')).toBe('0');
    expect(gauge?.getAttribute('aria-valuemax')).toBe('20000');
    expect(gauge?.getAttribute('aria-valuenow')).toBe('18000');
    expect(gauge?.getAttribute('aria-valuetext')).toBe(
      `18${N}000 requêtes restantes sur 20${N}000`
    );
    expect($(el, '.gauge .fill')?.getAttribute('width')).toBe('90');
    expect(gauge?.classList.contains('low')).toBe(false);
    expect($(el, '.q-sub')?.textContent?.trim()).toBe(`1${N}500 prévues par jour`);
    expect($(el, '.requests')?.textContent).toBe(`1${N}234 requêtes aujourd'hui, 62 % économisées`);
  });

  it('quota bas : la jauge passe en alerte, doublée d’un texte', async () => {
    const el = await mount(hass(collect(), [quota('1500')]));
    expect($(el, '.gauge')?.classList.contains('low')).toBe(true);
    expect($(el, '.q-val .q-alert')?.textContent).toBe('quota bas');
    expect($(el, '.gauge .fill')?.getAttribute('width')).toBe('8');
    // Sans compteurs, pas de ligne de requêtes.
    expect($(el, '.requests')).toBeNull();
  });

  it('bloqué jusqu’à une heure future, pas pour un blocage passé', async () => {
    const blocked = await mount(
      hass(collect(), [quota('0', { blocked_until: '2026-12-12T09:30:00+00:00' })])
    );
    expect($(blocked, '.q-sub .blocked')?.textContent).toBe("bloqué jusqu'à 10:30");
    expect($(blocked, '.q-val [aria-hidden]')?.textContent).toBe(`0 / 20${N}000`);
    expect($(blocked, '.q-val .q-alert')?.textContent).toBe('quota bas');
    const past = await mount(
      hass(collect(), [quota('19000', { blocked_until: '2026-12-12T08:30:00+00:00' })])
    );
    expect($(past, '.q-val')?.textContent?.trim()).toBe(`19${N}000 / 20${N}000`);
    expect($(past, '.blocked')).toBeNull();
  });

  it('un capteur de quota désactivé est simplement absent ; l’ordre des API est fixe', async () => {
    const bulk: EntitySpec = {
      entity_id: QUOTA_BULK,
      device: 'dev_api',
      translation_key: 'quota_disruptions_bulk',
      state: '900',
      attributes: { limit_day: 1000, planned_per_day: null },
    };
    const only = await mount();
    expect($$(only, '.qr .q-name').map((e) => e.textContent)).toEqual(['Départs']);
    const both = await mount(hass(collect(), [bulk, quota('18000')]));
    expect($$(both, '.qr .q-name').map((e) => e.textContent)).toEqual([
      'Départs',
      'Info trafic réseau',
    ]);
    // Une API inconnue garde son identifiant et passe après les autres.
    const other = await mount(
      hass(collect(), [
        { ...bulk, entity_id: 'sensor.api_prim_demo_quota_z', translation_key: 'quota_zeta' },
        { ...bulk, entity_id: 'sensor.api_prim_demo_quota_y', translation_key: 'quota_ypsilon' },
        quota('18000'),
      ])
    );
    expect($$(other, '.qr .q-name').map((e) => e.textContent)).toEqual([
      'Départs',
      'ypsilon',
      'zeta',
    ]);
  });

  it('quota inconnu, ou sans limite connue', async () => {
    const unknown = await mount(hass(collect(), [quota('unavailable'), ...counters]));
    expect($(unknown, '.q-val')?.textContent).toBe('quota inconnu');
    expect($(unknown, '.gauge')).toBeNull();
    const unloaded = await mount(hass(collect(), [{ ...quota('1'), unloaded: true }]));
    expect($(unloaded, '.q-val')?.textContent).toBe('quota inconnu');
    const nolimit = await mount(hass(collect(), [quota('500', { limit_day: null })]));
    expect($(nolimit, '.q-val')?.textContent).toBe('500 requêtes restantes');
    expect($(nolimit, '.gauge')).toBeNull();
  });

  it('aucun capteur de quota activé, mais des compteurs', async () => {
    const el = await mount(hass(collect(), counters));
    expect($(el, '.quota .cs-note')?.textContent).toBe('Aucun capteur de quota activé');
    expect($(el, '.requests')?.textContent).toBe(`1${N}234 requêtes aujourd'hui, 62 % économisées`);
    const one = await mount(hass(collect(), [{ ...counters[0]!, state: '1' }]));
    expect($(one, '.requests')?.textContent).toBe("1 requête aujourd'hui");
  });

  it('l’appareil API est celui de l’entrée des arrêts (config_entries)', async () => {
    const other: EntitySpec = {
      ...quota('300', { limit_day: 1000 }),
      entity_id: 'sensor.api_prim_autre_quota_restant_departs',
      device: 'dev_api_autre',
    };
    const h = makeHass([
      { entity_id: A, device: 'dev_chatelet', attributes: collect() },
      { entity_id: B, device: 'dev_defense', attributes: collect() },
      quota('18000'),
      other,
    ]);
    const demo = await mount(h);
    expect($(demo, '.q-val')?.textContent?.trim()).toBe(`18${N}000 / 20${N}000`);
    const autre = await mount(h, { device_id: ['dev_defense'] });
    expect($(autre, '.q-val')?.textContent?.trim()).toBe(`300 / 1${N}000`);
    // Par identifiant explicite (YAML) : l'appareil du capteur, lu dans le registre.
    const yaml = await mountCard('idf-mobilite-collect-card', { entities: [B] }, h);
    expect($(yaml, '.q-val')?.textContent?.trim()).toBe(`300 / 1${N}000`);
    // api_device_id choisit explicitement l'appareil.
    const chosen = await mount(h, { api_device_id: 'dev_api_autre' });
    expect($(chosen, '.q-val')?.textContent?.trim()).toBe(`300 / 1${N}000`);
  });

  it('appareil API introuvable : le dit, sans masquer les arrêts', async () => {
    const wrong = await mount(hass(), { api_device_id: 'dev_chatelet' });
    expect(text(wrong)).toContain('Appareil « API PRIM » introuvable : quota non affiché');
    expect($(wrong, '.cs-name')?.textContent).toBe('Gare Démo');
    const none = await mount(hass(collect(), []));
    expect(text(none)).toContain('Appareil « API PRIM » introuvable');
    expect($(none, '.qr')).toBeNull();
  });

  it('arrêts introuvable, indisponible et en chargement', async () => {
    const h = makeHass([
      { entity_id: A, device: 'dev_chatelet', state: 'unavailable', attributes: {} },
      { entity_id: B, device: 'dev_gare_de_lyon', unloaded: true },
      quota('18000'),
    ]);
    const el = await mount(h, { device_id: ['dev_chatelet', 'dev_gare_de_lyon', 'dev_vide'] });
    expect($$(el, '.empty').map((e) => e.textContent)).toEqual([
      'Châtelet - Les Halles : Données PRIM indisponibles',
      'Gare de Lyon : Chargement…',
      'Arrêt introuvable : Appareil sans capteur',
    ]);
    expect($(el, '.q-name')?.textContent).toBe('Départs');
  });

  it('show_stops et show_quota masquent chacun leur partie', async () => {
    const noStops = await mount(hass(), { show_stops: false });
    expect($(noStops, '.cs')).toBeNull();
    expect($(noStops, '.qr')).not.toBeNull();
    const noQuota = await mount(hass(), { show_quota: false });
    expect($(noQuota, '.quota')).toBeNull();
    expect($(noQuota, '.cs')).not.toBeNull();
  });

  it.each(['dark', 'light', 'ha'] as const)('thème %s', async (theme) => {
    const el = await mount(hass(), { theme });
    expect($(el, 'ha-card')?.classList.contains(`theme-${theme}`)).toBe(true);
    expect($(el, '.lvl.hot')).not.toBeNull();
    expect($(el, '.gauge')).not.toBeNull();
  });

  it('repeint quand un capteur de quota change', async () => {
    const h = hass();
    const el = await mount(h);
    const prev = h.states[QUOTA]!;
    el.hass = { ...h, states: { ...h.states, [QUOTA]: { ...prev, state: '17000' } } };
    await el.updateComplete;
    expect($(el, '.q-val')?.textContent?.trim()).toBe(`17${N}000 / 20${N}000`);
  });

  it('taille de la carte', async () => {
    const el = await mount(hass(), { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] });
    expect(el.getCardSize()).toBe(5);
    const yaml = await mountCard(
      'idf-mobilite-collect-card',
      { entities: [A], show_quota: false },
      hass()
    );
    expect(yaml.getCardSize()).toBe(2);
    const bare = document.createElement('idf-mobilite-collect-card');
    expect(bare.getCardSize()).toBe(3);
  });
});

describe('carte collecte : fonctions de libellé', () => {
  it('intervalle', () => {
    expect(intervalLabel(null)).toBe('pas de relevé périodique');
    expect(intervalLabel(0)).toBe('pas de relevé périodique');
    expect(intervalLabel(30)).toBe('relevé toutes les 30 s');
    expect(intervalLabel(90)).toBe('relevé toutes les 90 s');
    expect(intervalLabel(120)).toBe('relevé toutes les 2 min');
    expect(intervalLabel(900)).toBe('relevé toutes les 15 min');
    expect(intervalLabel(150)).toBe('relevé toutes les 3 min');
  });

  it('âge : depuis last_update, sinon data_age', () => {
    const info: CollectInfo = {
      interest: 'hot',
      reason: null,
      pollInterval: 60,
      dataAge: 7300,
      nextPoll: null,
    };
    expect(ageLabel(info, null, NOW)).toBe('il y a 2 h');
    expect(ageLabel(info, '2026-12-12T08:45:00+00:00', NOW)).toBe('il y a 15 min');
    expect(ageLabel(info, 'illisible', NOW)).toBe('il y a 2 h');
    // Un relevé daté du futur (horloges décalées) n'a pas d'âge négatif.
    expect(ageLabel(info, '2026-12-12T09:05:00+00:00', NOW)).toBe("il y a moins d'une minute");
    expect(ageLabel({ ...info, dataAge: null }, null, NOW)).toBe('');
  });

  it('raison', () => {
    expect(reasonLabel('habit')).toBe('Habitude');
    expect(reasonLabel('quota')).toBe('Quota PRIM tendu');
    expect(reasonLabel('sync')).toBe('Synchronisation active');
    expect(reasonLabel('sync_off')).toBe('Synchronisation désactivée');
    expect(reasonLabel('constructor')).toBe('Autre raison');
    expect(reasonLabel('inconnue')).toBe('Autre raison');
  });
});

describe('carte collecte : éditeur', () => {
  const flatten = (schema: HaFormSchema[]): HaFormSchema[] =>
    schema.flatMap((s) => (s.schema ? flatten(s.schema) : [s]));

  it('les interrupteurs portent leur défaut, l’appareil API est facultatif', () => {
    const form = IdfMobiliteCollectCard.getConfigForm();
    const fields = flatten(form.schema);
    expect(fields.map((f) => f.name)).toEqual([
      'device_id',
      'api_device_id',
      'title',
      'theme',
      'show_stops',
      'show_quota',
    ]);
    expect(fields.find((f) => f.name === 'show_stops')?.default).toBe(COLLECT_DEFAULTS.show_stops);
    expect(fields.find((f) => f.name === 'show_quota')?.default).toBe(COLLECT_DEFAULTS.show_quota);
    const api = fields.find((f) => f.name === 'api_device_id');
    if (!api) throw new Error('champ api_device_id absent');
    expect(api.required).toBeUndefined();
    expect(api.selector).toEqual({
      device: { filter: { integration: 'idf_mobilite' }, multiple: false },
    });
    expect(form.computeLabel(api)).toBe('Appareil « API PRIM »');
    expect(form.computeHelper(api)).toBe('Vide : celui de la clé API des arrêts choisis.');
  });

  it('le sélecteur multiple refuse une chaîne : l’éditeur passe en YAML', () => {
    const assert = IdfMobiliteCollectCard.getConfigForm().assertConfig;
    expect(() => assert?.({ device_id: 'dev_chatelet' })).toThrow(/liste/);
    expect(() => assert?.({ device_id: ['dev_chatelet'] })).not.toThrow();
  });

  it('configuration de départ', () => {
    expect(IdfMobiliteCollectCard.getStubConfig(hass())).toEqual({
      device_id: ['dev_chatelet'],
      theme: 'light',
    });
    expect(IdfMobiliteCollectCard.getStubConfig()).toEqual({ device_id: [], theme: 'light' });
  });

  it('le nom de l’arrêt est un titre de section, comme le quota', async () => {
    const el = await mount();
    expect($(el, 'h3.cs-name')?.textContent).toBe('Gare Démo');
    expect($(el, 'h3.sec')?.textContent).toBe('Quota PRIM du jour');
    const bare = await mount(hass(stopAttributes({ stop_name: 'Gare Démo' })));
    expect($(bare, '.cs-note')?.textContent).not.toBe('');
    expect($(bare, 'h3.cs-name')?.textContent).toBe('Gare Démo');
  });
});

describe('collecte : à la demande, sans arrêt, durées longues', () => {
  const asleep = {
    interest: 'suspended',
    interest_reason: 'none',
    poll_interval: null,
    polling: false,
    next_poll: null,
    sync_mode: 'on',
    sync_until: null,
  };
  it('un arrêt simplement en sommeil n’est pas « à la demande »', async () => {
    const el = await mount(hass(collect(asleep)));
    expect($(el, '.cs-note.sync')?.textContent).toBe('Synchronisation : permanente');
  });

  it('system_polling publié décide : faux, « à la demande » ; vrai, non', async () => {
    const off = await mount(hass(collect({ ...asleep, system_polling: false })));
    expect($(off, '.cs-note.sync')?.textContent).toBe(
      'Synchronisation : à la demande (relevés déclenchés par automatisation)'
    );
    const on = await mount(
      hass(
        collect({ ...asleep, interest: 'manual', interest_reason: 'manual', system_polling: true })
      )
    );
    expect($(on, '.cs-note.sync')?.textContent).toBe('Synchronisation : permanente');
  });

  it('sans arrêt mais avec api_device_id : le quota, pas « aucun arrêt »', async () => {
    const el = await mountCard(
      'idf-mobilite-collect-card',
      { api_device_id: 'dev_api' },
      makeHass([quota('18000'), ...counters])
    );
    expect($(el, '.quota .sec')?.textContent).toBe('Quota PRIM du jour');
    expect($(el, '.q-val [aria-hidden]')?.textContent).toBe(`18${N}000 / 20${N}000`);
    expect($(el, '.cs')).toBeNull();
    expect(text(el)).not.toContain('Choisissez un arrêt');
  });

  it('bloqué jusqu’à un autre jour : le jour est écrit', async () => {
    const el = await mount(
      hass(collect(), [quota('0', { blocked_until: '2026-12-13T07:30:00+00:00' })])
    );
    expect($(el, '.q-sub .blocked')?.textContent).toBe("bloqué jusqu'au 13/12 à 08:30");
  });

  it('ageLabel : au-delà de 24 h, en jours', () => {
    const info: CollectInfo = {
      interest: 'hot',
      reason: null,
      pollInterval: null,
      dataAge: null,
      nextPoll: null,
    };
    expect(ageLabel(info, '2026-12-11T10:00:00+00:00', NOW)).toBe('il y a 23 h');
    expect(ageLabel(info, '2026-12-11T09:00:00+00:00', NOW)).toBe('il y a 1 j');
    expect(ageLabel(info, '2026-12-09T08:00:00+00:00', NOW)).toBe('il y a 3 j');
  });
});
