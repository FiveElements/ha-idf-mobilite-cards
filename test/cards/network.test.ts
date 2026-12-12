import { describe, expect, it, vi } from 'vitest';
import { IdfMobiliteNetworkCard } from '../../src/cards/network';
import { resolveStops } from '../../src/core/resolve';
import { THEMES } from '../../src/core/types';
import { makeHass } from '../fixtures/hass';
import { LINES, NOW, dep, msg, stopAttributes } from '../fixtures/data';
import { $, $$, click, mountCard, text } from '../fixtures/mount';

const TAG = 'idf-mobilite-network-card';
const A = 'sensor.arret_demo_prochain_depart';
const B = 'sensor.arret_demo_b_prochain_depart';

/** Deux arrêts qui partagent le métro 14. */
const hass = (messages: unknown[] = [], messagesB: unknown[] = []) =>
  makeHass([
    {
      entity_id: A,
      device: 'dev_chatelet',
      attributes: stopAttributes({ lines: [LINES.bus, LINES.t3a, LINES.m14], messages }),
    },
    {
      entity_id: B,
      device: 'dev_gare_de_lyon',
      attributes: stopAttributes({
        stop_name: 'Gare de Lyon',
        lines: [LINES.m14, LINES.rerB],
        messages: messagesB,
      }),
    },
  ]);

const labels = (el: HTMLElement) => $$(el, '.tl .lp').map((e) => e.textContent?.trim());
const states = (el: HTMLElement) => $$(el, '.tl .st').map((e) => e.textContent?.trim());
const summary = (el: HTMLElement) => $(el, '.summary')?.textContent?.replace(/\s+/g, ' ').trim();

/** Un départ d'une ligne inconnue du référentiel, reconnue par sa seule référence. */
const unknown = (ref: string) => ({ line_id: '', line_ref: ref, line_label: ref });

/** Des lignes de métro synthétiques, pour l'ordre naturel des indices. */
const metro = (id: string, label: string) => ({ ...LINES.m14, line_id: id, line_label: label });

describe('carte info trafic réseau', () => {
  it('découvre tous les arrêts par le registre, sans autre plateforme ni capteur', async () => {
    const h = makeHass([
      { entity_id: A, device: 'dev_chatelet', attributes: stopAttributes({ lines: [LINES.m14] }) },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({ lines: [LINES.rerB] }),
      },
      // Un autre capteur de l'intégration et un capteur d'une autre intégration.
      {
        entity_id: 'sensor.arret_demo_minutes',
        device: 'dev_defense',
        translation_key: 'minutes_until_next',
        attributes: stopAttributes({ lines: [LINES.t3a] }),
      },
      {
        entity_id: 'sensor.autre_integration',
        device: 'dev_vide',
        platform: 'demo',
        attributes: stopAttributes({ lines: [LINES.bus] }),
      },
    ]);
    const stops = resolveStops(h, { type: 'x' }, { discover: true });
    expect(stops.map((s) => s.entityId)).toEqual([A, B]);
    // Sans l'option, rien n'est découvert : les autres cartes exigent un arrêt.
    expect(resolveStops(h, { type: 'x' })).toEqual([]);
    // Un arrêt configuré prime sur la découverte.
    expect(
      resolveStops(h, { type: 'x', device_id: ['dev_gare_de_lyon'] }, { discover: true }).map(
        (s) => s.entityId
      )
    ).toEqual([B]);
    expect(
      resolveStops(h, { type: 'x', entities: [A] }, { discover: true }).map((s) => s.entityId)
    ).toEqual([A]);

    const el = await mountCard(TAG, {}, h);
    expect(labels(el)).toEqual(['14', 'B']);
    expect(text(el)).toContain('Info trafic');
    expect(text(el)).not.toContain('Arrêt introuvable');
  });

  it('un device_id restreint la carte à ces arrêts', async () => {
    const el = await mountCard(TAG, { device_id: ['dev_gare_de_lyon'] }, hass());
    expect(labels(el)).toEqual(['14', 'B']);
  });

  it('fusionne une ligne desservie par deux arrêts et résume le trafic normal', async () => {
    const el = await mountCard(TAG, {}, hass());
    expect(labels(el)).toEqual(['14', 'B', 'T3a', '1001']);
    expect(states(el)).toEqual([
      'Trafic normal',
      'Trafic normal',
      'Trafic normal',
      'Trafic normal',
    ]);
    expect(summary(el)).toBe('Trafic normal sur les 4 lignes suivies');
    const one = await mountCard(
      TAG,
      { device_id: ['dev_chatelet'], only_disrupted: true },
      makeHass([
        {
          entity_id: A,
          device: 'dev_chatelet',
          attributes: stopAttributes({ lines: [LINES.m14] }),
        },
      ])
    );
    expect(summary(one)).toBe('Trafic normal sur la ligne suivie');
    expect($$(one, '.tl')).toHaveLength(0);
  });

  it('retient le pire état d’une ligne entre les arrêts, et tous ses messages une fois', async () => {
    const shared = msg(['m14'], { severity: 'information' });
    const worse = msg(['m14'], { id: 'travaux-14' });
    const el = await mountCard(TAG, {}, hass([shared], [shared, worse]));
    expect(labels(el)[0]).toBe('14');
    expect(states(el)[0]).toBe('Trafic perturbé');
    expect(summary(el)).toBe('1 ligne perturbée');
    await click(el, '.tl button.toggle');
    expect($$(el, 'ul.messages li')).toHaveLength(2);
  });

  it('l’interruption l’emporte, et l’interruption partielle sur la perturbation', async () => {
    const cut = msg(['m14'], { id: 'coupure', effect: 'NO_SERVICE' });
    // À Châtelet, un métro 14 suivi en temps réel roule encore : partielle.
    const h = (messagesB: unknown[], departures: unknown[] = [dep('m14', 3)]) =>
      makeHass([
        {
          entity_id: A,
          device: 'dev_chatelet',
          attributes: stopAttributes({
            lines: [LINES.m14],
            departures,
            messages: [cut],
          }),
        },
        {
          entity_id: B,
          device: 'dev_gare_de_lyon',
          attributes: stopAttributes({ lines: [LINES.m14], messages: messagesB }),
        },
      ]);
    const partial = await mountCard(TAG, {}, h([msg(['m14'])]));
    expect(states(partial)).toEqual(['Interruption partielle']);
    // Comme la carte trafic : un passage qui roule encore, d'où qu'il soit,
    // rend l'interruption partielle ; sans lui, elle est totale.
    const full = await mountCard(TAG, {}, h([cut], []));
    expect(states(full)).toEqual(['Trafic interrompu']);
    expect($(full, '.summary .st.stop')).not.toBeNull();
  });

  it('dédoublonne les messages de portée réseau entre arrêts', async () => {
    const strike = msg([], { id: 'greve', title: 'Mouvement social', scope: 'network' });
    const el = await mountCard(TAG, {}, hass([strike], [strike]));
    expect($(el, '.net-head')?.textContent).toBe('Sur tout le réseau');
    expect($$(el, '.net ul.messages li')).toHaveLength(1);
    expect($(el, '.net .msg-title')?.textContent).toBe('Mouvement social');
  });

  it('la section réseau s’arrête à cinq messages, puis déplie la suite', async () => {
    const many = Array.from({ length: 6 }, (_, i) => msg([], { id: `r${i}`, scope: 'network' }));
    const el = await mountCard(TAG, {}, hass(many));
    expect($$(el, '.net ul.messages li')).toHaveLength(5);
    await click(el, '.net button.more');
    expect($$(el, '.net ul.messages li')).toHaveLength(6);
  });

  it('only_disrupted ne garde que les lignes qui ne sont pas normales', async () => {
    const el = await mountCard(TAG, { only_disrupted: true }, hass([msg(['t3a'])]));
    expect(labels(el)).toEqual(['T3a']);
    expect($$(el, '.mode-head').map((h) => h.textContent)).toEqual(['Tramway']);
    expect(summary(el)).toBe('1 ligne perturbée');
  });

  it('show_messages à faux : ni messages à déplier, ni section réseau', async () => {
    const strike = msg([], { id: 'greve', scope: 'network' });
    const el = await mountCard(TAG, { show_messages: false }, hass([msg(['t3a']), strike]));
    expect(states(el)).toContain('Trafic perturbé');
    expect($(el, '.tl button')).toBeNull();
    expect($(el, '.net')).toBeNull();
  });

  it('un arrêt indisponible empêche « Trafic normal » et le résumé le dit', async () => {
    const h = makeHass([
      { entity_id: A, device: 'dev_chatelet', attributes: stopAttributes({ lines: [LINES.m14] }) },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        state: 'unavailable',
        attributes: stopAttributes({ stop_name: 'Gare de Lyon', lines: [LINES.rerB] }),
      },
    ]);
    const el = await mountCard(TAG, {}, h);
    expect($(el, '.empty.problem')?.textContent).toContain(
      'Gare de Lyon : données PRIM indisponibles'
    );
    expect(summary(el)).toBe('1 arrêt sans données : ses lignes ne sont pas comptées');
    expect(text(el)).not.toContain('Trafic normal sur');
    expect(labels(el)).toEqual(['14']);

    const calm = await mountCard(TAG, { only_disrupted: true }, h);
    expect($(calm, '.empty.problem')).not.toBeNull();
    expect(text(calm)).not.toContain('Aucun incident');
    // La ligne 14 est masquée : le résumé ne conclut pas pour autant.
    expect($$(calm, '.tl')).toHaveLength(0);
    expect(summary(calm)).toBe('1 arrêt sans données : ses lignes ne sont pas comptées');
  });

  it('un arrêt introuvable et une ligne en échec sont dits dans le résumé', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          lines: [LINES.m14, LINES.t3a],
          errors: [`${LINES.t3a.line_id}: PrimError`],
        }),
      },
    ]);
    const el = await mountCard(TAG, { device_id: ['dev_chatelet', 'dev_vide', 'dev_defense'] }, h);
    expect(text(el)).toContain('Arrêt introuvable : Appareil sans capteur');
    expect(summary(el)).toBe(
      '1 ligne en état inconnu · 2 arrêts sans données : leurs lignes ne sont pas comptées'
    );
    expect($(el, '.summary .st.unknown')).not.toBeNull();
    expect(text(el)).not.toContain('PrimError');
  });

  it('trie par mode puis par indice naturel, avec un en-tête par mode', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          lines: [
            LINES.cable,
            LINES.bus,
            LINES.t3a,
            LINES.transilien,
            LINES.rerB,
            metro('C09011', '10'),
            LINES.m14,
            metro('C09010', '2'),
          ],
        }),
      },
    ]);
    const el = await mountCard(TAG, {}, h);
    expect(labels(el)).toEqual(['2', '10', '14', 'B', 'P', 'T3a', '1001', 'C1']);
    expect($$(el, '.mode-head').map((e) => e.textContent)).toEqual([
      'Métro',
      'RER',
      'Train',
      'Tramway',
      'Bus',
      'Transport par câble',
    ]);
  });

  it('reconstruit les lignes depuis les départs, et écarte celles sans identifiant comme la carte trafic', async () => {
    const attributes: Record<string, unknown> = stopAttributes({
      departures: [
        dep('m14', 3),
        dep('m14', 8),
        dep('bus', 4, unknown('X1')),
        dep('bus', 6, unknown('X2')),
        dep('bus', 9, unknown('X1')),
        // Ni identifiant ni référence : aucune ligne à suivre.
        dep('bus', 12, unknown('')),
      ],
    });
    delete attributes.lines;
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', attributes }]);
    const el = await mountCard(TAG, {}, h);
    expect(labels(el)).toEqual(['14']);
  });

  it('dit quand aucun arrêt n’existe, et quand aucune ligne n’est connue', async () => {
    const none = await mountCard(TAG, {}, makeHass());
    expect(text(none)).toContain('Aucun arrêt Île-de-France Mobilités configuré');
    const empty = await mountCard(
      TAG,
      {},
      makeHass([{ entity_id: A, device: 'dev_chatelet', attributes: stopAttributes() }])
    );
    expect(text(empty)).toContain('Aucune ligne connue pour vos arrêts');
    // Les autres cartes gardent leur message : elles exigent un arrêt.
    const board = await mountCard('idf-mobilite-board-card', {}, makeHass());
    expect(text(board)).toContain('Choisissez un arrêt');
  });

  it('un arrêt seul et indisponible n’affiche que son bandeau', async () => {
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', state: 'unavailable' }]);
    const el = await mountCard(TAG, {}, h);
    expect($(el, '.empty.problem')?.textContent).toContain('données PRIM indisponibles');
    expect($(el, '.summary')).toBeNull();
  });

  it('signale un relevé périmé et une interrogation suspendue', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          lines: [LINES.m14],
          last_update: '2026-12-12T08:00:00+00:00',
        }),
      },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({
          stop_name: 'Gare de Lyon',
          lines: [LINES.rerB],
          polling: false,
          last_update: '2026-12-12T08:30:00+00:00',
        }),
      },
    ]);
    const el = await mountCard(TAG, {}, h);
    expect($(el, '.empty.stale')?.textContent).toBe('Données de 09:00 : mise à jour en échec');
    expect(text(el)).toContain('Gare de Lyon : interrogation suspendue');
    expect(labels(el)).toEqual(['14', 'B']);
  });

  it('synchronisation désactivée : un seul bandeau neutre pour tous les arrêts', async () => {
    const off = {
      polling: false,
      interest: 'suspended',
      interest_reason: 'sync_off',
      sync_mode: 'off',
    };
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          ...off,
          lines: [LINES.m14],
          last_update: '2026-12-12T08:30:00+00:00',
        }),
      },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({
          ...off,
          stop_name: 'Gare de Lyon',
          lines: [LINES.rerB],
          last_update: '2026-12-12T08:45:00+00:00',
        }),
      },
    ]);
    const el = await mountCard(TAG, {}, h);
    expect($$(el, '.empty.sync-off').map((e) => e.textContent)).toEqual([
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données de 09:30)',
    ]);
    expect($$(el, '.empty')).toHaveLength(1);
    expect(text(el)).not.toContain('interrogation suspendue');
    expect(labels(el)).toEqual(['14', 'B']);
  });

  it('getCardSize se calcule sans rendu', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const el = document.createElement(TAG);
    expect(el.getCardSize()).toBe(3);
    el.setConfig({ type: `custom:${TAG}` });
    el.hass = hass([msg([], { id: 'greve', scope: 'network' })]);
    // Résumé, section réseau, quatre lignes, quatre en-têtes de mode.
    expect(el.getCardSize()).toBe(1 + Math.ceil((1 + 1 + 4 + 4 * 0.5) * 0.8));
    el.setConfig({ type: `custom:${TAG}`, device_id: ['dev_chatelet', 'dev_vide'] });
    // Résumé, section réseau, trois lignes et trois en-têtes, un bandeau.
    expect(el.getCardSize()).toBe(1 + Math.ceil((1 + 1 + 3 + 3 * 0.5 + 1) * 0.8));
  });

  it('éditeur : appareil facultatif en liste, valeurs par défaut affichées', () => {
    const form = IdfMobiliteNetworkCard.getConfigForm();
    expect(() => form.assertConfig?.({ type: 'x', device_id: 'dev_chatelet' })).toThrow('liste');
    expect(() => form.assertConfig?.({ type: 'x' })).not.toThrow();
    const fields = form.schema.flatMap((s) => s.schema ?? [s]);
    const device = fields.find((f) => f.name === 'device_id');
    expect(device?.required).toBe(false);
    expect(device?.selector).toMatchObject({ device: { multiple: true } });
    expect(fields.find((f) => f.name === 'only_disrupted')?.default).toBe(false);
    expect(fields.find((f) => f.name === 'show_messages')?.default).toBe(true);
    expect(form.computeLabel({ name: 'only_disrupted' })).toBe(
      'Masquer les lignes au trafic normal'
    );
    expect(IdfMobiliteNetworkCard.getStubConfig()).toEqual({ theme: 'light' });
  });

  it.each(THEMES)('thème %s', async (theme) => {
    const el = await mountCard(TAG, { theme }, hass());
    expect($(el, 'ha-card')?.classList.contains(`theme-${theme}`)).toBe(true);
    expect(labels(el)).toHaveLength(4);
  });

  it('un thème inconnu retombe sur l’écran en station', async () => {
    const el = await mountCard(TAG, { theme: 'neon' }, hass());
    expect($(el, 'ha-card')?.classList.contains('theme-dark')).toBe(true);
  });

  it('les rangées de chaque groupe forment une liste', async () => {
    const el = await mountCard(TAG, {}, hass([msg(['t3a'])]));
    expect(labels(el)).toEqual(['14', 'B', 'T3a', '1001']);
    expect($$(el, 'ul.rows[role="list"]')).toHaveLength($$(el, '.mode-head').length);
    expect($$(el, 'ul.rows[role="list"] > li > .tl')).toHaveLength(4);
  });

  it('titres sans saut de niveau : h3 sous le titre de la carte, h2 sans titre', async () => {
    const strike = msg([], { id: 'greve', scope: 'network' });
    const titled = await mountCard(TAG, {}, hass([strike]));
    expect($(titled, 'h2.title')?.textContent).toBe('Info trafic');
    expect($(titled, 'h3.net-head')).not.toBeNull();
    const groups = $$(titled, 'h3.mode-head').map((h) => h.textContent);
    expect(groups.length).toBeGreaterThan(0);
    const bare = await mountCard(TAG, { title: '' }, hass([strike]));
    expect($(bare, '.title')).toBeNull();
    expect($$(bare, 'h3')).toHaveLength(0);
    expect($(bare, 'h2.net-head')?.textContent).toBe('Sur tout le réseau');
    expect($$(bare, 'h2.mode-head').map((h) => h.textContent)).toEqual(groups);
  });

  it('l’éditeur explique que le champ d’arrêts est facultatif', () => {
    const form = IdfMobiliteNetworkCard.getConfigForm();
    expect(form.computeHelper({ name: 'device_id' })).toBe(
      "Vide : tous les arrêts de l'intégration."
    );
    expect(form.computeHelper({ name: 'title' })).toBeUndefined();
  });
});

describe('carte réseau : même état que la carte trafic', () => {
  const SYNC_OFF = {
    polling: false,
    interest: 'suspended',
    interest_reason: 'sync_off',
    sync_mode: 'off',
  };
  it('une ligne se juge sur les départs et messages de tous ses arrêts', async () => {
    // Le 14 est interrompu d'après Gare de Lyon, mais un passage temps réel
    // roule encore à Châtelet : interruption partielle, comme la carte trafic.
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({ lines: [LINES.m14], departures: [dep('m14', 3)] }),
      },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({
          stop_name: 'Gare de Lyon',
          lines: [LINES.m14],
          messages: [msg(['m14'], { effect: 'NO_SERVICE' })],
        }),
      },
    ]);
    const devices = { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] };
    const net = await mountCard(TAG, devices, h);
    const traffic = await mountCard('idf-mobilite-traffic-card', devices, h);
    expect(states(net)).toEqual(['Interruption partielle']);
    expect(states(traffic)).toEqual(states(net));
  });

  it('un arrêt en pause sans relevé est compté comme non lu, jamais « Trafic normal »', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({ ...SYNC_OFF, last_update: null, lines: [LINES.t3a] }),
      },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({ stop_name: 'Gare de Lyon', lines: [LINES.rerB] }),
      },
    ]);
    const el = await mountCard(TAG, {}, h);
    expect(states(el)).toEqual(['Trafic normal', 'État inconnu']);
    expect(summary(el)).toBe('1 ligne en état inconnu · 1 arrêt sans relevé récent');
  });
});
