import { describe, expect, it, vi } from 'vitest';
import {
  configuredDevices,
  configuredEntities,
  firstStopDevice,
  resolveApi,
  resolveStops,
  stopEntityOfDevice,
} from '../src/core/resolve';
import { makeHass } from './fixtures/hass';
import { stopAttributes } from './fixtures/data';

const A = 'sensor.arret_demo_prochain_depart';
const B = 'sensor.arret_demo_b_prochain_depart';

const hass = () =>
  makeHass([
    {
      entity_id: 'sensor.arret_demo_minutes',
      device: 'dev_chatelet',
      translation_key: 'minutes_until_next',
    },
    { entity_id: A, device: 'dev_chatelet', attributes: stopAttributes() },
    {
      entity_id: B,
      device: 'dev_gare_de_lyon',
      attributes: stopAttributes({ stop_name: 'Gare de Lyon' }),
    },
    { entity_id: 'sensor.autre_integration', device: 'dev_vide', platform: 'demo' },
  ]);

describe('résolution des arrêts', () => {
  it("retrouve le capteur « Prochain départ » d'un appareil par le registre", () => {
    expect(stopEntityOfDevice(hass(), 'dev_chatelet')).toBe(A);
  });

  it('ignore les autres clés de traduction et les autres intégrations', () => {
    expect(stopEntityOfDevice(hass(), 'dev_vide')).toBeUndefined();
  });

  it("un appareil de l'intégration sans capteur « Prochain départ » n'a pas d'arrêt", () => {
    // Le même registre porte un appareil complet : seul celui qui n'a qu'un
    // capteur d'une autre clé de traduction reste sans arrêt.
    const h = makeHass([
      {
        entity_id: 'sensor.arret_demo_b_minutes',
        device: 'dev_gare_de_lyon',
        translation_key: 'minutes_until_next',
      },
      { entity_id: A, device: 'dev_chatelet', attributes: stopAttributes() },
    ]);
    expect(stopEntityOfDevice(h, 'dev_chatelet')).toBe(A);
    expect(stopEntityOfDevice(h, 'dev_gare_de_lyon')).toBeUndefined();
  });

  it('accepte un appareil seul ou une liste', () => {
    expect(configuredDevices({ type: 'x', device_id: 'dev_chatelet' })).toEqual(['dev_chatelet']);
    expect(configuredDevices({ type: 'x', device_id: ['a', '', 'b'] })).toEqual(['a', 'b']);
    expect(configuredDevices({ type: 'x' })).toEqual([]);
  });

  it('accepte entity et entities explicites', () => {
    expect(configuredEntities({ type: 'x', entities: [A], entity: B })).toEqual([A, B]);
    expect(configuredEntities({ type: 'x' })).toEqual([]);
  });

  it("résout appareil → entité, avec le nom de l'appareil", () => {
    const [stop] = resolveStops(hass(), { type: 'x', device_id: 'dev_chatelet' });
    expect(stop).toMatchObject({ entityId: A, status: 'ok', name: 'Châtelet - Les Halles' });
    expect(stop?.data?.commune).toBe('Paris');
  });

  it('préfère le nom donné par l’utilisateur à l’appareil', () => {
    const h = makeHass([{ entity_id: A, device: 'dev_defense', attributes: stopAttributes() }]);
    expect(resolveStops(h, { type: 'x', device_id: 'dev_defense' })[0]?.name).toBe('Bureau');
  });

  it('dédoublonne un appareil donné deux fois', () => {
    const stops = resolveStops(hass(), {
      type: 'x',
      device_id: ['dev_chatelet', 'dev_gare_de_lyon', 'dev_chatelet'],
    });
    expect(stops.map((s) => s.entityId)).toEqual([A, B]);
  });

  it('device_id prime sur entity et entities', () => {
    const stops = resolveStops(hass(), {
      type: 'x',
      entity: A,
      entities: [A],
      device_id: 'dev_gare_de_lyon',
    });
    expect(stops.map((s) => s.entityId)).toEqual([B]);
    // Sans appareil, les identifiants explicites servent.
    const explicit = resolveStops(hass(), { type: 'x', entity: B, device_id: [] });
    expect(explicit.map((s) => s.entityId)).toEqual([B]);
  });

  it('l’index appareil → capteur suit la référence du registre', () => {
    const h = hass();
    expect(stopEntityOfDevice(h, 'dev_chatelet')).toBe(A);
    // Même objet : l'index déjà calculé sert, sans relire le registre.
    const spy = vi.spyOn(Object, 'values');
    expect(stopEntityOfDevice(h, 'dev_gare_de_lyon')).toBe(B);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    // Nouveau registre (Home Assistant remplace l'objet) : nouvel index.
    const { [A]: _removed, ...rest } = h.entities;
    expect(stopEntityOfDevice({ ...h, entities: rest }, 'dev_chatelet')).toBeUndefined();
    expect(stopEntityOfDevice({ ...h, entities: rest }, 'dev_gare_de_lyon')).toBe(B);
  });

  it('un appareil sans capteur tombe en « introuvable »', () => {
    const [stop] = resolveStops(hass(), { type: 'x', device_id: 'dev_vide' });
    expect(stop).toMatchObject({
      status: 'missing',
      name: 'Appareil sans capteur',
      entityId: undefined,
    });
  });

  it('une entité explicite absente tombe en « introuvable »', () => {
    const [stop] = resolveStops(hass(), { type: 'x', entity: 'sensor.arret_inexistant' });
    expect(stop).toMatchObject({ status: 'missing', ref: 'sensor.arret_inexistant' });
  });

  it('une entité au registre mais non chargée tombe en « indisponible », pas en « introuvable »', () => {
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', unloaded: true }]);
    expect(resolveStops(h, { type: 'x', device_id: 'dev_chatelet' })[0]?.status).toBe(
      'unavailable'
    );
  });

  it('un état unavailable tombe en « indisponible »', () => {
    const h = makeHass([
      { entity_id: A, device: 'dev_chatelet', state: 'unavailable', attributes: stopAttributes() },
    ]);
    expect(resolveStops(h, { type: 'x', device_id: 'dev_chatelet' })[0]?.status).toBe(
      'unavailable'
    );
  });

  it('un état unknown avec des attributs reste exploitable (aucun départ prévu)', () => {
    const h = makeHass([
      { entity_id: A, device: 'dev_chatelet', state: 'unknown', attributes: stopAttributes() },
    ]);
    expect(resolveStops(h, { type: 'x', device_id: 'dev_chatelet' })[0]?.status).toBe('ok');
  });

  it('un état unknown sans attribut est indisponible', () => {
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', state: 'unknown' }]);
    expect(resolveStops(h, { type: 'x', device_id: 'dev_chatelet' })[0]?.status).toBe(
      'unavailable'
    );
  });

  it('une entité hors registre mais présente dans les états se résout', () => {
    const h = makeHass([
      { entity_id: A, unregistered: true, attributes: stopAttributes({ stop_name: '' }) },
    ]);
    const [stop] = resolveStops(h, { type: 'x', entity: A });
    expect(stop).toMatchObject({ status: 'ok', name: 'Châtelet - Les Halles' });
  });

  it("retombe sur l'identifiant quand aucun nom n'est publié", () => {
    const h = makeHass([{ entity_id: A, unregistered: true, attributes: { departures: [] } }]);
    expect(resolveStops(h, { type: 'x', entity: A })[0]?.name).toBe(A);
  });

  it('firstStopDevice rend le premier appareil d’arrêt, ou rien', () => {
    expect(firstStopDevice(hass())).toBe('dev_chatelet');
    expect(firstStopDevice(makeHass())).toBeUndefined();
    expect(firstStopDevice(undefined)).toBeUndefined();
  });
});

describe('identifiant explicite d’un autre capteur', () => {
  it('un capteur de l’appareil qui n’est pas « Prochain départ » est introuvable', () => {
    const h = makeHass([
      {
        entity_id: 'sensor.arret_demo_minutes',
        device: 'dev_chatelet',
        translation_key: 'minutes_until_next',
        state: '7',
      },
    ]);
    expect(resolveStops(h, { type: 'x', entity: 'sensor.arret_demo_minutes' })[0]?.status).toBe(
      'missing'
    );
  });

  it('hors registre, les attributs décident', () => {
    const h = makeHass([
      { entity_id: 'sensor.autre', unregistered: true, state: '7', attributes: {} },
      {
        entity_id: 'sensor.arret_demo_c',
        unregistered: true,
        attributes: stopAttributes(),
      },
      { entity_id: 'sensor.arret_demo_d', unregistered: true, state: 'unavailable' },
    ]);
    const stops = resolveStops(h, {
      type: 'x',
      entities: ['sensor.autre', 'sensor.arret_demo_c', 'sensor.arret_demo_d'],
    });
    expect(stops.map((s) => s.status)).toEqual(['missing', 'ok', 'unavailable']);
  });

  it('hors registre et à « unknown », les attributs décident encore', () => {
    const h = makeHass([
      { entity_id: 'sensor.autre', unregistered: true, state: 'unknown', attributes: {} },
      {
        entity_id: 'sensor.arret_demo_c',
        unregistered: true,
        state: 'unknown',
        attributes: stopAttributes(),
      },
    ]);
    const stops = resolveStops(h, { type: 'x', entities: ['sensor.autre', 'sensor.arret_demo_c'] });
    expect(stops.map((s) => s.status)).toEqual(['missing', 'ok']);
  });

  it('un identifiant hérité d’Object est introuvable, sans lever', () => {
    const stops = resolveStops(hass(), {
      type: 'x',
      entities: ['constructor', '__proto__', 'toString', A],
    });
    expect(stops.map((s) => s.status)).toEqual(['missing', 'missing', 'missing', 'ok']);
  });

  it('des attributs qui ne sont pas un objet ne font pas lever la résolution', () => {
    const h = hass();
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- le test fournit exprès des attributs absents, ce que le type interdit.
    h.states[A] = { ...h.states[A]!, attributes: undefined as unknown as Record<string, unknown> };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- idem, une chaîne à la place de l'objet.
    h.states[B] = { ...h.states[B]!, attributes: 'x' as unknown as Record<string, unknown> };
    expect(
      resolveStops(h, { type: 'x', device_id: ['dev_chatelet', 'dev_gare_de_lyon'] }).map(
        (s) => s.status
      )
    ).toEqual(['unavailable', 'unavailable']);
    // Le registre dit que c'est bien le capteur : il existe, sans état exploitable.
    expect(resolveStops(h, { type: 'x', entity: A })[0]?.status).toBe('unavailable');
  });
});

describe('resolveApi : configuration YAML par entities', () => {
  const QUOTA = 'sensor.api_prim_demo_quota_restant_departs';
  const apiHass = () =>
    makeHass([
      { entity_id: A, device: 'dev_chatelet', attributes: stopAttributes() },
      { entity_id: B, device: 'dev_fantome', attributes: stopAttributes() },
      { entity_id: QUOTA, device: 'dev_api', translation_key: 'quota_stop_monitoring' },
    ]);

  it("retrouve l'appareil API par le capteur, sans device_id", () => {
    // Un identifiant hors du registre est ignoré ; le capteur connu suffit.
    const api = resolveApi(apiHass(), {
      type: 'custom:idf-mobilite-collect-card',
      entities: ['sensor.arret_demo_inconnu', A],
    });
    expect(api?.deviceId).toBe('dev_api');
    expect(api?.quotas).toEqual([{ api: 'stop_monitoring', entityId: QUOTA }]);
  });

  it("rien si l'appareil de l'arrêt ou de l'API manque au registre des appareils", () => {
    const config = { type: 'custom:idf-mobilite-collect-card', entities: [A] };
    const h = apiHass();
    expect(resolveApi(h, config)?.deviceId).toBe('dev_api');
    // L'appareil du capteur B n'est pas au registre des appareils.
    expect(resolveApi(h, { ...config, entities: [B] })).toBeUndefined();
    const { dev_api: _api, ...devices } = h.devices;
    expect(resolveApi({ ...h, devices }, config)).toBeUndefined();
  });
});
