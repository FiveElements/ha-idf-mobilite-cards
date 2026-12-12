import { describe, expect, it } from 'vitest';
import { IdfMobiliteNextCard } from '../../src/cards/next';
import { makeHass } from '../fixtures/hass';
import { dep, msg, stopAttributes } from '../fixtures/data';
import { $, $$, mountCard, text } from '../fixtures/mount';

const A = 'sensor.arret_demo_prochain_depart';
const hass = (attributes: Record<string, unknown> = {}, state?: string) =>
  makeHass([
    { entity_id: A, device: 'dev_chatelet', state, attributes: stopAttributes(attributes) },
  ]);

const DEPS = [
  dep('t3a', 2, { destination: 'Porte de Vincennes' }),
  dep('m14', 4, { destination: 'Olympiades' }),
  dep('t3a', 9, { destination: 'Pont du Garigliano' }),
  dep('t3a', 15, { destination: 'Porte de Vincennes' }),
];

describe('tuile prochain passage', () => {
  it('affiche les count premiers passages, avec le pictogramme du premier', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: DEPS })
    );
    expect($(el, '.name')?.textContent).toBe('Châtelet - Les Halles');
    expect($$(el, '.nrow')).toHaveLength(2);
    expect($(el, '.lp.tram')?.textContent?.trim()).toBe('T3a');
    expect($(el, '.mp.tram')?.textContent).toBe('T');
    expect($(el, '.alert')).toBeNull();
  });

  it('filtre par ligne et par destination', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet', line: 'T3a', destination: 'vincennes', count: 4 },
      hass({ departures: DEPS })
    );
    const rows = $$(el, '.nrow');
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.textContent?.includes('Porte de Vincennes'))).toBe(true);
  });

  it('nom affiché personnalisé et entité explicite', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { entity: A, name: 'Vers le bureau' },
      hass({ departures: DEPS })
    );
    expect($(el, '.name')?.textContent).toBe('Vers le bureau');
  });

  it('alerte sur la ligne du premier passage seulement', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: DEPS, messages: [msg(['t3a'], { effect: 'NO_SERVICE' })] })
    );
    expect($(el, '.alert.stop')?.getAttribute('title')).toBe('Trafic interrompu');
    const other = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet', line: '14' },
      hass({ departures: DEPS, messages: [msg(['t3a'])] })
    );
    expect($(other, '.alert')).toBeNull();
    expect($(other, '.nrow')).not.toBeNull();
  });

  it('aucun passage après filtre', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet', line: 'T9' },
      hass({ departures: DEPS })
    );
    expect(text(el)).toContain('Aucun passage prévu');
    expect($(el, '.name')?.textContent).toBe('Châtelet - Les Halles');
  });

  it('indisponible et introuvable', async () => {
    const un = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({}, 'unavailable')
    );
    expect(text(un)).toContain('Données PRIM indisponibles');
    const missing = await mountCard('idf-mobilite-next-card', { device_id: 'dev_vide' }, hass());
    expect(text(missing)).toContain('Arrêt introuvable : dev_vide');
  });

  it('saute les passages supprimés, partis ou dépassés, comme le capteur', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet', count: 4 },
      hass({
        departures: [
          dep('m14', -5, { destination: 'Parti depuis longtemps' }),
          dep('t3a', 1, { status: 'cancelled', destination: 'Supprimé' }),
          dep('t3a', 2, { status: 'departed', destination: 'Déjà parti' }),
          dep('m14', 4, { destination: 'Olympiades' }),
        ],
        messages: [msg(['t3a'], { effect: 'NO_SERVICE' })],
      })
    );
    const rows = $$(el, '.nrow');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('Olympiades');
    // Le pictogramme et l'alerte suivent le premier passage qu'on peut prendre.
    expect($(el, '.lp.metro')?.textContent?.trim()).toBe('14');
    expect($(el, '.alert')).toBeNull();
  });

  it('une liste d’appareils est ramenée au premier', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass({ departures: DEPS })
    );
    expect($(el, '.name')?.textContent).toBe('Châtelet - Les Halles');
    const empty = await mountCard('idf-mobilite-next-card', { device_id: [] }, hass());
    expect(text(empty)).toContain("Choisissez un arrêt dans l'éditeur de la carte.");
  });

  it('l’éditeur visuel refuse une liste et explique pourquoi', () => {
    const assertConfig = IdfMobiliteNextCard.getConfigForm().assertConfig;
    if (!assertConfig) throw new Error('assertConfig absent');
    expect(() => assertConfig({ type: 'x', device_id: ['dev_chatelet'] })).toThrow(
      'La tuile suit un seul arrêt'
    );
    expect(() => assertConfig({ type: 'x', device_id: 'dev_chatelet' })).not.toThrow();
  });

  it('stub, taille, grille et formulaire à appareil unique', () => {
    expect(IdfMobiliteNextCard.getStubConfig(hass())).toEqual({
      device_id: 'dev_chatelet',
      count: 2,
      theme: 'dark',
    });
    expect(IdfMobiliteNextCard.getStubConfig(makeHass())).toMatchObject({ device_id: '' });
    const el = document.createElement('idf-mobilite-next-card');
    expect(el.getCardSize()).toBe(2);
    expect(el.getGridOptions()).toEqual({ columns: 6, min_columns: 3, rows: 'auto' });
    expect(IdfMobiliteNextCard.getConfigForm().schema[0]).toMatchObject({
      selector: { device: { filter: { integration: 'idf_mobilite' }, multiple: false } },
    });
  });
});
