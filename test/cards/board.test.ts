import { describe, expect, it } from 'vitest';
import { BOARD_DEFAULTS, IdfMobiliteBoardCard } from '../../src/cards/board';
import { makeHass, type EntitySpec } from '../fixtures/hass';
import { dep, leaveAt, msg, stopAttributes } from '../fixtures/data';
import { $, $$, click, mountCard, text } from '../fixtures/mount';

const A = 'sensor.arret_demo_prochain_depart';
const B = 'sensor.arret_demo_b_prochain_depart';
/** Synchronisation désactivée (intégration v0.5) : l'arrêt n'est plus relevé. */
const SYNC_OFF = {
  polling: false,
  interest: 'suspended',
  interest_reason: 'sync_off',
  sync_mode: 'off',
};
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
    expect($(el, 'h3.stop-head')?.textContent).toContain('Châtelet - Les Halles');
    expect($(el, '.commune')?.textContent).toBe('Paris');
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    const rows = $$(el, '.row');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Aéroport CDG 2');
    expect(rows[0]?.querySelectorAll('.time')).toHaveLength(2);
    expect(rows[0]?.querySelector('.mission')?.textContent).toBe('QIKI');
    const platform = rows[0]?.querySelector('.platform');
    expect(platform?.querySelector('small')?.textContent).toBe('Voie');
    expect(platform?.querySelector('.sr-only')?.textContent).toBe('Voie ');
    expect(platform?.lastChild?.textContent).toBe('2');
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
    // En-tête, puis nom de l'arrêt et 8 rangées d'environ 40 px.
    expect(el.getCardSize()).toBe(9);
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
    // Le bandeau nomme les lignes touchées plutôt que de compter les messages.
    expect(button?.textContent).toContain('Perturbations sur');
    expect($(el, '.banner-lines .lp')?.textContent?.trim()).toBe('T3a');
    expect($(el, '.banner-lines .sr-only')?.textContent).toBe(' Tramway ligne T3a,');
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
    expect(text(el)).toContain('Arrêt introuvable : Appareil sans capteur');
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
    expect(el.getCardSize()).toBe(17);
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

  it('getConfigForm : sélecteur d’appareil multiple filtré sur les arrêts de l’intégration', () => {
    const form = IdfMobiliteBoardCard.getConfigForm();
    expect(form.schema[0]).toEqual({
      name: 'device_id',
      required: true,
      selector: {
        device: {
          filter: { integration: 'idf_mobilite' },
          entity: { integration: 'idf_mobilite', domain: 'sensor', device_class: 'enum' },
          multiple: true,
        },
      },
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
    expect(el.getGridOptions()).toEqual({ columns: 12, min_columns: 6, rows: 'auto' });
  });

  it('getCardSize suit max_departures et reste borné', () => {
    const el = document.createElement('idf-mobilite-board-card');
    el.setConfig({ type: 'x', device_id: ['a'], max_departures: 2 });
    expect(el.getCardSize()).toBe(4);
    el.setConfig({ type: 'x', device_id: ['a', 'b', 'c'], max_departures: 30 });
    expect(el.getCardSize()).toBe(40);
  });

  it('getCardSize compte le bandeau unique de synchronisation désactivée', async () => {
    const calm = await mount({ departures: [] }, { max_departures: 2 });
    expect(calm.getCardSize()).toBe(4);
    const off = await mount({ ...SYNC_OFF, departures: [] }, { max_departures: 2 });
    expect($$(off, '.empty.sync-off')).toHaveLength(1);
    expect(off.getCardSize()).toBe(5);
  });

  it('chaque champ de l’éditeur annonce la valeur par défaut que la carte applique', () => {
    const fields = IdfMobiliteBoardCard.getConfigForm().schema.flatMap((s) => s.schema ?? [s]);
    const defaults: Record<string, unknown> = { ...BOARD_DEFAULTS, theme: 'dark' };
    for (const f of fields) {
      if (f.name in defaults) expect(f.default, f.name).toBe(defaults[f.name]);
    }
    expect(fields.filter((f) => f.default !== undefined)).toHaveLength(
      Object.keys(defaults).length
    );
  });

  it('l’éditeur visuel refuse un device_id en chaîne, la carte l’accepte', async () => {
    const assertConfig = IdfMobiliteBoardCard.getConfigForm().assertConfig;
    if (!assertConfig) throw new Error('assertConfig absent');
    expect(() => assertConfig({ type: 'x', device_id: 'dev_chatelet' })).toThrow(
      'écrivez « device_id » sous forme de liste'
    );
    expect(() => assertConfig({ type: 'x', device_id: ['dev_chatelet'] })).not.toThrow();
    expect(() => assertConfig({ type: 'x' })).not.toThrow();
    const el = await mountCard(
      'idf-mobilite-board-card',
      { device_id: 'dev_chatelet' },
      makeHass([stop({ departures: [dep('m14', 2)] })])
    );
    expect($$(el, '.row')).toHaveLength(1);
  });

  it('cartouche Transilien : la lettre seule', async () => {
    const el = await mount({
      departures: [dep('transilien', 3, { line_label: 'Transilien P', destination: 'Gare Démo' })],
    });
    expect($(el, '.lp.rail')?.textContent?.trim()).toBe('P');
    expect($(el, '.picto')?.getAttribute('aria-label')).toBe('Train ligne P');
  });

  it('signale un quai en échec et passe ses horaires en style non actualisé', async () => {
    const QUAY = 'STIF:StopPoint:Q:900001:';
    const el = await mount({
      last_update: '2026-12-12T08:52:00+00:00',
      errors: [`${QUAY}: PrimError`],
      departures: [dep('m14', 4, { stop_ref: QUAY }), dep('t3a', 6)],
    });
    expect($(el, '.empty.stale')?.textContent).toBe('Données de 09:52 : mise à jour en échec');
    const times = $$(el, '.time');
    expect(times[0]?.classList.contains('theoretical')).toBe(true);
    expect(times[0]?.getAttribute('title')).toBe('horaire non actualisé');
    expect(times[1]?.classList.contains('theoretical')).toBe(false);
    // Le texte brut de l'erreur ne s'affiche jamais.
    expect(text(el)).not.toContain('PrimError');
  });

  it('signale un relevé trop ancien, et rien quand il est frais', async () => {
    const old = await mount({
      last_update: '2026-12-12T08:30:00+00:00',
      departures: [dep('m14', 4)],
    });
    expect($(old, '.empty.stale')?.textContent).toContain('09:30');
    const fresh = await mount({ departures: [dep('m14', 4)] });
    expect($(fresh, '.empty.stale')).toBeNull();
    expect($(fresh, '.row')).not.toBeNull();
  });

  it('« Interrogation suspendue » quand polling vaut false, sans « Aucun départ »', async () => {
    const el = await mount({
      polling: false,
      last_update: '2026-12-12T08:30:00+00:00',
      departures: [],
    });
    expect(text(el)).toContain('Interrogation suspendue');
    expect(text(el)).not.toContain('Aucun départ prévu');
    const on = await mount({ polling: true, departures: [] });
    expect(text(on)).toContain('Aucun départ prévu');
    expect(text(on)).not.toContain('Interrogation suspendue');
  });

  it('pas de bandeau sans minuterie quand une automatisation garde le relevé frais', async () => {
    const el = await mount({ polling: false, departures: [] });
    expect(text(el)).not.toContain('Interrogation suspendue');
    expect(text(el)).toContain('Aucun départ prévu');
    const unknown = await mount({ polling: false, last_update: null, departures: [] });
    expect(text(unknown)).toContain('Interrogation suspendue');
  });

  it('synchronisation désactivée : un seul bandeau neutre, à l’heure la plus ancienne des arrêts', async () => {
    const h = makeHass([
      stop({ ...SYNC_OFF, last_update: '2026-12-12T08:35:00+00:00', departures: [dep('m14', 4)] }),
      stop(
        {
          ...SYNC_OFF,
          stop_name: 'Gare de Lyon',
          last_update: '2026-12-12T08:30:00+00:00',
          departures: [],
        },
        { entity_id: B, device: 'dev_gare_de_lyon' }
      ),
    ]);
    const el = await mountCard(
      'idf-mobilite-board-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      h
    );
    const banners = $$(el, '.empty.sync-off');
    expect(banners).toHaveLength(1);
    expect(banners[0]?.textContent).toBe(
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données de 09:30)'
    );
    expect($$(el, '.section')).toHaveLength(2);
    // Ni bandeau orange, ni « mise à jour en échec » pour un relevé seulement ancien.
    expect(text(el)).not.toContain('Interrogation suspendue');
    expect($(el, '.empty.stale')).toBeNull();
    expect(text(el)).not.toContain('Aucun départ prévu');
    // Les horaires gardent le style non actualisé.
    expect($(el, '.time')?.classList.contains('theoretical')).toBe(true);
  });

  it('synchronisation désactivée : un quai en échec reste signalé, heure omise si inconnue', async () => {
    const QUAY = 'STIF:StopPoint:Q:900001:';
    const el = await mount({
      ...SYNC_OFF,
      last_update: null,
      errors: [`${QUAY}: PrimError`],
      departures: [dep('m14', 4, { stop_ref: QUAY })],
    });
    expect($(el, '.empty.sync-off')?.textContent).toBe(
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés'
    );
    expect($(el, '.empty.stale')?.textContent).toBe(
      'Mise à jour en échec : horaires non actualisés'
    );
    expect(text(el)).not.toContain('PrimError');
  });

  it('sans sync_mode, ou en « on » / « timed » : « Interrogation suspendue » comme avant', async () => {
    const pause = {
      polling: false,
      interest: 'suspended',
      last_update: '2026-12-12T08:30:00+00:00',
      departures: [],
    };
    const cards = await Promise.all([
      mount(pause),
      mount({ ...pause, sync_mode: 'on' }),
      mount({ ...pause, sync_mode: 'timed' }),
    ]);
    for (const el of cards) {
      expect(text(el)).toContain('Interrogation suspendue');
      expect($(el, '.empty.sync-off')).toBeNull();
    }
    // Un arrêt en pause et un autre sans sync_mode : chacun son bandeau.
    const h = makeHass([
      stop({ ...SYNC_OFF, last_update: '2026-12-12T08:30:00+00:00' }),
      stop(
        { polling: false, last_update: '2026-12-12T08:30:00+00:00' },
        { entity_id: B, device: 'dev_gare_de_lyon' }
      ),
    ]);
    const both = await mountCard(
      'idf-mobilite-board-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      h
    );
    expect($$(both, '.empty.sync-off')).toHaveLength(1);
    expect($$(both, '.empty.state:not(.sync-off)').map((e) => e.textContent)).toEqual([
      'Interrogation suspendue : horaires et messages ne sont plus actualisés',
    ]);
  });

  it('pastille « Partir dans » et horaire trop juste atténué', async () => {
    const el = await mount({
      walk: { minutes: 7, distance_m: 550 },
      departures: [
        dep('m14', 3, { leave_at: leaveAt(-4) }),
        dep('m14', 12, { leave_at: leaveAt(5) }),
      ],
    });
    const chip = $(el, '.row .leave');
    expect(chip?.getAttribute('title')).toBe('Partir dans 5 min');
    expect(chip?.querySelector('.sr-only')?.textContent).toBe('Partir dans 5 min');
    const cells = $$(el, '.row .tc');
    expect(cells[0]?.classList.contains('late')).toBe(true);
    expect(cells[1]?.classList.contains('late')).toBe(false);
    expect($(el, '.walk')?.textContent).toBe('7 min à pied (550 m)');

    const off = await mount(
      { walk: { minutes: 7 }, departures: [dep('m14', 12, { leave_at: leaveAt(5) })] },
      { show_leave: false }
    );
    expect($(off, '.leave')).toBeNull();
    expect($(off, '.walk')).toBeNull();
    expect($(off, '.row')).not.toBeNull();
  });

  it('temps de marche sans distance, et distance seule non affichée', async () => {
    const minutes = await mount({ walk: { minutes: 7 } });
    expect($(minutes, '.walk')?.textContent).toBe('7 min à pied');
    // La clé du catalogue exige les minutes : une distance seule ne s'affiche pas.
    const distance = await mount({ walk: { distance_m: 550 } });
    expect($(distance, '.walk')).toBeNull();
    expect($(distance, 'h3.stop-head')?.textContent).toContain('Châtelet - Les Halles');
  });

  it('une rangée dont aucun passage ne roule a la destination barrée', async () => {
    const el = await mount({
      departures: [
        dep('m14', 3, { status: 'notExpected', destination: 'Olympiades' }),
        dep('m14', 9, { running: false, destination: 'Olympiades' }),
        dep('rerB', 4, { destination: 'Aéroport CDG 2' }),
      ],
    });
    const rows = $$(el, '.row');
    expect(rows.map((r) => r.classList.contains('cancelled'))).toEqual([true, false]);
    expect(rows[0]?.querySelector('.dest')?.textContent).toBe('Olympiades');
  });

  it('plafonne la liste dépliée et propose la suite', async () => {
    const messages = Array.from({ length: 8 }, (_, i) => msg(['t3a'], { id: `m${i}` }));
    const el = await mount({ departures: [dep('t3a', 4)], messages });
    await click(el, '.banner button.toggle');
    expect($$(el, 'ul.messages li')).toHaveLength(5);
    expect($(el, 'button.more')?.textContent?.trim()).toBe('Afficher les 3 autres messages');
    const more = $(el, 'button.more');
    expect(more?.getAttribute('aria-expanded')).toBe('false');
    if (more instanceof HTMLButtonElement) more.focus();
    await click(el, 'button.more');
    expect($$(el, 'ul.messages li')).toHaveLength(8);
    // Le bouton reste, bascule, et garde le focus : on peut replier.
    expect($(el, 'button.more')).toBe(more);
    expect(more?.textContent?.trim()).toBe('Afficher moins');
    expect(more?.getAttribute('aria-expanded')).toBe('true');
    expect(el.shadowRoot?.activeElement).toBe(more);
    await click(el, 'button.more');
    expect($$(el, 'ul.messages li')).toHaveLength(5);
    expect(more?.textContent?.trim()).toBe('Afficher les 3 autres messages');
    expect(more?.getAttribute('aria-expanded')).toBe('false');
  });

  it('bandeau : chaque ligne touchée n’est lue qu’une fois, le chevron est décoratif', async () => {
    const el = await mount({ departures: [dep('t3a', 4)], messages: [msg(['t3a'])] });
    const lines = $(el, '.banner-lines');
    expect(lines?.querySelector('.lp')?.getAttribute('aria-hidden')).toBe('true');
    expect(lines?.querySelector('.lp')?.textContent?.trim()).toBe('T3a');
    expect(lines?.querySelector('.sr-only')?.textContent).toBe(' Tramway ligne T3a,');
    expect($(el, '.banner .chev')?.getAttribute('aria-hidden')).toBe('true');
    expect($(el, '.banner .chev')?.getAttribute('icon')).toBe('mdi:chevron-down');
  });

  it('bandeau : l’état publié par l’intégration prime', async () => {
    const el = await mount({
      departures: [dep('t3a', 4)],
      messages: [msg(['t3a'], { severity: 'information' })],
      traffic_status: 'warn',
    });
    expect($(el, '.banner.warn')).not.toBeNull();
    expect($(el, '.banner button')?.textContent).toContain('Perturbations sur');
  });

  it('bandeau : un « stop » publié pour une panne d’ascenseur reste une information', async () => {
    const el = await mount({
      departures: [dep('t3a', 4)],
      messages: [msg(['t3a'], { severity: 'information', effect: 'NO_SERVICE' })],
      traffic_status: 'stop',
    });
    expect($(el, '.banner.info')).not.toBeNull();
    expect($(el, '.banner button')?.textContent).toContain('Informations sur');
  });

  it('bandeau : interruption démentie par un passage temps réel, comme la tuile', async () => {
    const el = await mount({
      departures: [dep('t3a', 4)],
      messages: [msg(['t3a'], { effect: 'NO_SERVICE' })],
    });
    expect($(el, '.banner.warn')).not.toBeNull();
    expect($(el, '.banner button')?.textContent).toContain('Perturbations sur');
    const gone = await mount({
      departures: [dep('t3a', 4, { realtime: false })],
      messages: [msg(['t3a'], { effect: 'NO_SERVICE' })],
    });
    expect($(gone, '.banner button')?.textContent).toContain('Interruptions sur');
  });

  it('un ascenseur hors service ne fait pas un bandeau « perturbation »', async () => {
    const el = await mount({
      departures: [dep('t3a', 4)],
      messages: [msg(['t3a'], { severity: 'information', effect: 'NO_SERVICE' })],
    });
    expect($(el, '.banner.info')).not.toBeNull();
    expect($(el, '.banner button')?.textContent).toContain('Informations sur');
  });

  it('voie libellée « Quai » hors du ferré, et lisible à l’écran', async () => {
    const el = await mount({ departures: [dep('bus', 4, { platform: 'A' })] });
    expect($(el, '.platform small')?.textContent).toBe('Quai');
  });

  it('bandeau : compte les perturbations quand aucune ligne touchée n’est connue', async () => {
    const el = await mount({
      messages: [
        msg(['t3a']),
        msg(['t3a'], { id: 'b' }),
        msg(['t3a'], { id: 'c', severity: 'information' }),
      ],
    });
    expect($(el, '.banner button')?.textContent).toContain('2 perturbations en cours');
    expect($(el, '.banner-lines')).toBeNull();
  });

  it('quai en échec sans heure de relevé lisible', async () => {
    const el = await mount({ last_update: null, errors: ['STIF:StopPoint:Q:900001:: PrimError'] });
    expect($(el, '.empty.stale')?.textContent).toBe(
      'Mise à jour en échec : horaires non actualisés'
    );
  });

  it('pastille « Partez » quand c’est l’heure', async () => {
    const el = await mount({ departures: [dep('m14', 9, { leave_at: leaveAt(0) })] });
    expect($(el, '.row .leave.now [aria-hidden="true"]:not(ha-icon)')?.textContent).toBe('Partez');
  });
});

describe('tableau : messages expirés et dates', () => {
  it('un message expiré ne fait plus de bandeau', async () => {
    const old = msg(['m14'], { valid_until: '2026-12-12T08:00:00+00:00' });
    const el = await mount({ departures: [dep('m14', 3)], messages: [old] });
    expect($$(el, '.row')).toHaveLength(1);
    expect($(el, '.banner')).toBeNull();
  });

  it('le bandeau ne compte et ne déplie que les messages en cours', async () => {
    const old = msg(['m14'], {
      title: 'Ancien',
      effect: 'NO_SERVICE',
      valid_until: '2026-12-12T08:00:00+00:00',
    });
    const live = msg(['m14'], { id: 'actuel', title: 'Actuel', severity: 'information' });
    const el = await mount({ departures: [dep('m14', 3)], messages: [old, live] });
    expect($(el, '.banner.info')).not.toBeNull();
    await click(el, '.banner .toggle');
    expect($$(el, '.messages .msg-title').map((e) => e.textContent)).toEqual(['Actuel']);
  });

  it('« Données du 11/12 à 18:00 » quand le relevé n’est pas d’aujourd’hui', async () => {
    const el = await mount({
      departures: [dep('m14', 3)],
      last_update: '2026-12-11T17:00:00+00:00',
    });
    expect($(el, '.empty.stale')?.textContent).toBe(
      'Données du 11/12 à 18:00 : mise à jour en échec'
    );
  });

  it('synchronisation désactivée : le jour du relevé s’il n’est pas d’aujourd’hui', async () => {
    const el = await mount({ ...SYNC_OFF, last_update: '2026-12-11T17:00:00+00:00' });
    expect($(el, '.empty.sync-off')?.textContent).toBe(
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données du 11/12 à 18:00)'
    );
  });
});
