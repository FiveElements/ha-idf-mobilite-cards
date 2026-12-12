import { describe, expect, it } from 'vitest';
import {
  configuredDevices,
  configuredEntities,
  firstStopDevice,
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

  it('dédoublonne une entité donnée deux fois', () => {
    const stops = resolveStops(hass(), {
      type: 'x',
      entities: [A],
      device_id: ['dev_chatelet', 'dev_gare_de_lyon'],
    });
    expect(stops.map((s) => s.entityId)).toEqual([A, B]);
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
