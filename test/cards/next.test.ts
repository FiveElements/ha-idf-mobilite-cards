import { describe, expect, it } from 'vitest';
import { IdfMobiliteNextCard } from '../../src/cards/next';
import { makeHass } from '../fixtures/hass';
import { LINES, dep, inMinutes, msg, stopAttributes } from '../fixtures/data';
import { $, $$, mountCard, text } from '../fixtures/mount';

const A = 'sensor.arret_demo_prochain_depart';
/** Synchronisation désactivée (intégration v0.5) : l'arrêt n'est plus relevé. */
const SYNC_OFF = {
  polling: false,
  interest: 'suspended',
  interest_reason: 'sync_off',
  sync_mode: 'off',
};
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
      { device_id: 'dev_chatelet', line: 'T3a' },
      hass({ departures: DEPS })
    );
    expect($(el, '.name')?.textContent).toBe('Châtelet - Les Halles');
    expect($$(el, '.nrow')).toHaveLength(2);
    expect($(el, '.top .lp.tram')?.textContent?.trim()).toBe('T3a');
    expect($(el, '.top .mp.tram')?.textContent).toBe('T');
    // Une seule ligne : pas de pictogramme répété par rangée.
    expect($(el, '.nrow .picto')).toBeNull();
    expect($(el, '.alert')).toBeNull();
  });

  it('chaque rangée porte son pictogramme quand les lignes diffèrent', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: DEPS })
    );
    const rows = $$(el, '.nrow');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelector('.picto')?.getAttribute('aria-label')).toBe('Tramway ligne T3a');
    expect(rows[1]?.querySelector('.picto')?.getAttribute('aria-label')).toBe('Métro ligne 14');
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
    const theoretical = DEPS.map((d) => ({ ...d, realtime: false }));
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: theoretical, messages: [msg(['t3a'], { effect: 'NO_SERVICE' })] })
    );
    const alert = $(el, '.alert.stop');
    expect(alert?.getAttribute('title')).toBe('Trafic interrompu');
    expect(alert?.getAttribute('role')).toBe('img');
    expect(alert?.getAttribute('aria-label')).toBe('Trafic interrompu');
    // Un tram suivi en temps réel roule encore : interruption partielle.
    const partial = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: DEPS, messages: [msg(['t3a'], { effect: 'NO_SERVICE' })] })
    );
    expect($(partial, '.alert.warn')?.getAttribute('title')).toBe('Interruption partielle');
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
    // Le nom de l'appareil, pas son identifiant interne.
    expect(text(missing)).toContain('Arrêt introuvable : Appareil sans capteur');
    expect(text(missing)).not.toContain('dev_vide');
  });

  it('l’alerte lit l’état publié de la ligne (lines[].traffic_status)', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({
        departures: [dep('t3a', 2)],
        lines: [{ ...LINES.t3a, traffic_status: 'warn' }],
      })
    );
    expect($(el, '.alert.warn')?.getAttribute('aria-label')).toBe('Trafic perturbé');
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

  it('« Partir dans » sous les rangées, masqué par show_leave: false', async () => {
    const attrs = {
      walk: { minutes: 7, distance_m: 550 },
      departures: [
        dep('t3a', 3, { leave_at: inMinutes(-5) }),
        dep('t3a', 14, { leave_at: inMinutes(4) }),
      ],
    };
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass(attrs)
    );
    expect($(el, '.tile > .leave')?.textContent?.trim()).toBe('Partir dans 4 min');
    const off = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet', show_leave: false },
      hass(attrs)
    );
    expect($(off, '.leave')).toBeNull();
    expect($$(off, '.nrow')).toHaveLength(2);
    const none = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: DEPS })
    );
    expect($(none, '.leave')).toBeNull();
    expect($(none, '.nrow')).not.toBeNull();
  });

  it('« Partez maintenant » à l’heure dite', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: [dep('t3a', 9, { leave_at: inMinutes(0) })] })
    );
    expect($(el, '.leave.now')?.textContent?.trim()).toBe('Partez maintenant');
  });

  it('synchronisation désactivée : bandeau neutre, horaires théoriques', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({
        ...SYNC_OFF,
        last_update: '2026-12-12T08:30:00+00:00',
        departures: [dep('t3a', 5)],
      })
    );
    expect($$(el, '.empty.sync-off').map((e) => e.textContent)).toEqual([
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données de 09:30)',
    ]);
    expect(text(el)).not.toContain('Interrogation suspendue');
    expect($(el, '.empty.stale')).toBeNull();
    expect($(el, '.time')?.classList.contains('theoretical')).toBe(true);
    const empty = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({
        ...SYNC_OFF,
        departures: [],
      })
    );
    expect($(empty, '.empty.sync-off')).not.toBeNull();
    expect(text(empty)).not.toContain('Aucun passage prévu');
  });

  it('interrogation suspendue et horaires non actualisés', async () => {
    const off = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ polling: false, last_update: '2026-12-12T08:30:00+00:00', departures: [] })
    );
    expect(text(off)).toContain('Interrogation suspendue');
    expect(text(off)).not.toContain('Aucun passage prévu');
    const stale = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({
        errors: ['STIF:StopPoint:Q:00000:: PrimError'],
        departures: [dep('t3a', 5)],
      })
    );
    expect($(stale, '.empty.stale')).not.toBeNull();
    expect($(stale, '.time')?.classList.contains('theoretical')).toBe(true);
  });

  it('suit la décision running de l’intégration', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({
        departures: [
          dep('t3a', 2, { running: false, destination: 'Sans montée' }),
          dep('m14', 4, { destination: 'Olympiades' }),
        ],
      })
    );
    expect($$(el, '.nrow')).toHaveLength(1);
    expect($(el, '.nrow .dest')?.textContent).toBe('Olympiades');
  });

  it('le formulaire annonce les valeurs par défaut de la tuile', () => {
    const fields = IdfMobiliteNextCard.getConfigForm().schema.flatMap((s) => s.schema ?? [s]);
    expect(fields.find((f) => f.name === 'count')?.default).toBe(2);
    expect(fields.find((f) => f.name === 'show_leave')?.default).toBe(true);
    expect(fields.find((f) => f.name === 'theme')?.default).toBe('dark');
  });
});
