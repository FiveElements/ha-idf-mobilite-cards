import { describe, expect, it } from 'vitest';
import { IdfMobiliteBoardCard } from '../../src/cards/board';
import { makeHass, type EntitySpec } from '../fixtures/hass';
import { dep, msg, stopAttributes } from '../fixtures/data';
import { $, $$, click, mountCard, text } from '../fixtures/mount';

const A = 'sensor.arret_demo_prochain_depart';
const stop = (
  attributes: Record<string, unknown>,
  extra: Partial<EntitySpec> = {}
): EntitySpec => ({
  entity_id: A,
  device: 'dev_chatelet',
  attributes: stopAttributes(attributes),
  ...extra,
});
const mount = (attributes: Record<string, unknown>, config: Record<string, unknown> = {}) =>
  mountCard(
    'idf-mobilite-board-card',
    { device_id: ['dev_chatelet'], ...config },
    makeHass([stop(attributes)])
  );

describe('carte tableau des départs', () => {
  it("affiche l'arrêt, la commune, l'horloge et les rangées groupées", async () => {
    const el = await mount({
      departures: [
        dep('rerB', 3, { destination: 'Aéroport CDG 2', platform: '2', mission: 'QIKI' }),
        dep('rerB', 11, { destination: 'Aéroport CDG 2', platform: '2' }),
        dep('m14', 5, { destination: 'Olympiades' }),
      ],
    });
    expect($(el, '.stop-head')?.textContent).toContain('Châtelet - Les Halles');
    expect($(el, '.commune')?.textContent).toBe('Paris');
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    const rows = $$(el, '.row');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Aéroport CDG 2');
    expect(rows[0]?.querySelectorAll('.time')).toHaveLength(2);
    expect(rows[0]?.querySelector('.mission')?.textContent).toBe('QIKI');
    expect(rows[0]?.querySelector('.platform')?.textContent).toBe('2');
    expect(rows[0]?.querySelector('.mp.rer')?.textContent).toBe('RER');
    expect(rows[0]?.querySelector('.lp.rail')?.textContent?.trim()).toBe('B');
    expect(rows[1]?.querySelector('.lp.metro')).not.toBeNull();
  });

  it('respecte layout list, max_departures et les interrupteurs', async () => {
    const el = await mount(
      {
        departures: [
          dep('rerB', 3, { destination: 'Aéroport CDG 2', platform: '2', mission: 'QIKI' }),
          dep('rerB', 6, { destination: 'Aéroport CDG 2' }),
          dep('rerB', 9, { destination: 'Aéroport CDG 2' }),
        ],
      },
      {
        layout: 'list',
        max_departures: 2,
        show_platform: false,
        show_mission: false,
        show_clock: false,
      }
    );
    expect($$(el, '.row')).toHaveLength(2);
    expect($(el, '.platform')).toBeNull();
    expect($(el, '.mission')).toBeNull();
    expect($(el, '.clock-now')).toBeNull();
    expect($(el, '.row .time')).not.toBeNull();
  });

  it('times_per_row borne les horaires par rangée', async () => {
    const el = await mount(
      { departures: [1, 2, 3, 4].map((n) => dep('m14', n * 3)) },
      { times_per_row: 3 }
    );
    expect($$(el, '.row .time')).toHaveLength(3);
  });

  it('barre une rangée dont tous les passages sont supprimés', async () => {
    const el = await mount({ departures: [dep('t3a', 4, { status: 'cancelled' })] });
    expect($(el, '.row.cancelled')).not.toBeNull();
    expect($(el, '.time.status')?.textContent).toContain('Supprimé');
  });

  it('pastille de retard et horaire prévu en infobulle', async () => {
    const el = await mount({
      departures: [dep('rerB', 8, { delay: 4, aimed: '2026-12-12T09:04:00Z' })],
    });
    const delay = $(el, '.delay');
    expect(delay?.textContent?.trim()).toBe('+4');
    expect(delay?.getAttribute('title')).toBe('Prévu à 10:04');
  });

  it('masque les passages partis depuis plus d’une minute', async () => {
    const el = await mount({
      departures: [
        dep('m14', -3, { destination: 'Parti' }),
        dep('m14', -1, { destination: 'Juste là' }),
        dep('t3a', 6, { destination: 'Plus tard' }),
      ],
    });
    const dests = $$(el, '.dest').map((e) => e.textContent?.trim());
    expect(dests).toEqual(['Juste là', 'Plus tard']);
    expect($(el, '.time.now')?.textContent).toContain("À l'approche");
  });

  it('device_id prime sur une entité explicite restée dans le YAML', async () => {
    const h = makeHass([
      stop({ stop_name: 'Châtelet - Les Halles' }),
      {
        entity_id: 'sensor.arret_demo_b_prochain_depart',
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({ stop_name: 'Gare de Lyon' }),
      },
    ]);
    const el = await mountCard(
      'idf-mobilite-board-card',
      { device_id: ['dev_gare_de_lyon'], entity: A },
      h
    );
    expect($$(el, '.stop-head')).toHaveLength(1);
    expect($(el, '.stop-head span')?.textContent).toBe('Gare de Lyon');
    expect(el.getCardSize()).toBe(6);
  });

  it('dit quand aucun départ n’est prévu', async () => {
    const el = await mount({ departures: [] });
    expect(text(el)).toContain('Aucun départ prévu');
    expect($(el, '.row')).toBeNull();
  });

  it('bandeau de messages dépliable', async () => {
    const el = await mount({
      departures: [dep('t3a', 4)],
      messages: [msg(['t3a']), msg(['t3a'], { severity: 'information', id: 'i1' })],
    });
    const button = $(el, '.banner button');
    expect($(el, '.banner.warn')).not.toBeNull();
    // Régression : l'en-tête d'arrêt s'appelait « stop », comme l'état
    // « interrompu » du bandeau, qui héritait alors de sa mise en page flex.
    expect($(el, '.stop')).toBeNull();
    expect(button?.textContent).toContain('1 perturbation en cours');
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect($(el, 'ul.messages')).toBeNull();
    await click(el, '.banner button');
    expect($(el, '.banner button')?.getAttribute('aria-expanded')).toBe('true');
    expect($$(el, 'ul.messages li')).toHaveLength(2);
    expect($(el, '.msg-text')?.textContent).toBe('Trafic ralenti\nentre deux stations.');
    await click(el, '.banner button');
    expect($(el, 'ul.messages')).toBeNull();
  });

  it('bandeau « information » au pluriel, et masqué par show_messages: false', async () => {
    const attrs = {
      messages: [
        msg(['t3a'], { severity: 'information', id: 'a' }),
        msg(['t3a'], { severity: 'information', id: 'b' }),
      ],
    };
    const el = await mount(attrs);
    expect($(el, '.banner.info')?.textContent).toContain('2 informations trafic');
    const hidden = await mount(attrs, { show_messages: false });
    expect($(hidden, '.banner')).toBeNull();
    expect(text(hidden)).toContain('Aucun départ prévu');
  });

  it('arrêt introuvable et données indisponibles', async () => {
    const hass = makeHass([
      stop(
        {},
        {
          entity_id: 'sensor.arret_demo_b_prochain_depart',
          device: 'dev_gare_de_lyon',
          state: 'unavailable',
        }
      ),
    ]);
    const el = await mountCard(
      'idf-mobilite-board-card',
      { device_id: ['dev_vide', 'dev_gare_de_lyon'] },
      hass
    );
    expect(text(el)).toContain('Arrêt introuvable : dev_vide');
    expect(text(el)).toContain('Données PRIM indisponibles');
    expect($$(el, '.section')).toHaveLength(2);
  });

  it('plusieurs arrêts par entités explicites', async () => {
    const hass = makeHass([
      stop({ departures: [dep('m14', 2)] }),
      {
        entity_id: 'sensor.arret_demo_b_prochain_depart',
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({ stop_name: 'Gare de Lyon', commune: '' }),
      },
    ]);
    const el = await mountCard(
      'idf-mobilite-board-card',
      { entities: [A, 'sensor.arret_demo_b_prochain_depart'] },
      hass
    );
    expect($$(el, '.section')).toHaveLength(2);
    expect(text(el)).toContain('Gare de Lyon');
    expect(el.getCardSize()).toBe(10);
  });

  it('getStubConfig choisit le premier appareil d’arrêt, en liste', () => {
    const hass = makeHass([stop({})]);
    expect(IdfMobiliteBoardCard.getStubConfig(hass)).toEqual({
      device_id: ['dev_chatelet'],
      layout: 'grouped',
      theme: 'dark',
    });
    expect(IdfMobiliteBoardCard.getStubConfig(makeHass())).toMatchObject({ device_id: [] });
  });

  it('getConfigForm : sélecteur d’appareil multiple filtré sur l’intégration', () => {
    const form = IdfMobiliteBoardCard.getConfigForm();
    expect(form.schema[0]).toEqual({
      name: 'device_id',
      required: true,
      selector: { device: { filter: { integration: 'idf_mobilite' }, multiple: true } },
    });
    const names = JSON.stringify(form.schema);
    for (const n of [
      'layout',
      'max_departures',
      'times_per_row',
      'show_messages',
      'show_platform',
      'show_clock',
      'show_mission',
      'theme',
      'title',
    ]) {
      expect(names).toContain(`"${n}"`);
    }
    expect(form.computeLabel({ name: 'layout' })).toBe('Disposition');
    expect(form.computeLabel({ name: 'inconnu' })).toBe('inconnu');
    expect(form.computeHelper({ name: 'device_id' })).toContain('appareil');
    expect(form.computeHelper({ name: 'layout' })).toBeUndefined();
  });

  it('getCardSize sans configuration et grille par défaut', () => {
    const el = document.createElement('idf-mobilite-board-card');
    expect(el.getCardSize()).toBe(3);
    expect(el.getGridOptions()).toEqual({ columns: 12, min_columns: 4, rows: 'auto' });
  });
});
