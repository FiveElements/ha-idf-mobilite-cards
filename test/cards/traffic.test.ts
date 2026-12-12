import { describe, expect, it, vi } from 'vitest';
import { IdfMobiliteTrafficCard } from '../../src/cards/traffic';
import { makeHass } from '../fixtures/hass';
import { LINES, NOW, dep, msg, stopAttributes } from '../fixtures/data';
import { $, $$, click, mountCard, text } from '../fixtures/mount';

const A = 'sensor.arret_demo_prochain_depart';
const B = 'sensor.arret_demo_b_prochain_depart';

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
      attributes: stopAttributes({ lines: [LINES.m14, LINES.rerB], messages: messagesB }),
    },
  ]);

describe('carte état du trafic', () => {
  it('une ligne par ligne desservie, sans doublon, triée par mode', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass()
    );
    const labels = $$(el, '.tl .lp').map((e) => e.textContent?.trim());
    expect(labels).toEqual(['14', 'B', 'T3a', '1001']);
    expect(text(el)).toContain('État du trafic');
    expect($$(el, '.st.ok')).toHaveLength(4);
    // Sans message, rien à déplier : un bloc simple, pas un bouton désactivé.
    expect($$(el, '.tl .static')).toHaveLength(4);
    expect($(el, '.tl button')).toBeNull();
  });

  it('les quatre statuts', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass(
        [msg(['t3a'], { severity: 'information' }), msg(['bus'])],
        // Aucun départ du RER B n'est suivi : l'interruption n'est pas démentie.
        [msg(['rerB'], { effect: 'NO_SERVICE' })]
      )
    );
    const status = $$(el, '.st').map((e) => e.textContent?.trim());
    expect(status).toEqual([
      'Trafic normal',
      'Trafic interrompu',
      'Information',
      'Trafic perturbé',
    ]);
  });

  it('déplie les messages d’une ligne', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'] },
      hass([msg(['t3a'])])
    );
    const index = $$(el, '.tl button').findIndex((b) => b.textContent?.includes('Trafic perturbé'));
    expect(index).toBe(0);
    expect($$(el, '.tl button')[index]?.getAttribute('aria-expanded')).toBe('false');
    await click(el, '.tl button', index);
    expect($$(el, '.tl button')[index]?.getAttribute('aria-expanded')).toBe('true');
    expect($$(el, 'ul.messages li')).toHaveLength(1);
    expect($(el, '.msg-title')?.textContent).toBe('Travaux');
    // Le chevron répète aria-expanded : il est décoratif.
    expect($(el, '.tl .chev')?.getAttribute('icon')).toBe('mdi:chevron-up');
    expect($(el, '.tl .chev')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('un message partagé par deux arrêts n’apparaît qu’une fois', async () => {
    const shared = msg(['m14']);
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass([shared], [shared])
    );
    await click(el, '.tl button');
    expect($$(el, 'ul.messages li')).toHaveLength(1);
  });

  it('hide_normal masque les lignes sans incident', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'], hide_normal: true },
      hass([msg(['t3a'])])
    );
    expect($$(el, '.tl')).toHaveLength(1);
    const calm = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'], hide_normal: true, title: '' },
      hass()
    );
    expect(text(calm)).toContain('Aucun incident sur vos lignes');
    expect($(calm, '.header')).toBeNull();
  });

  it('dit quand aucune ligne n’est connue', async () => {
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', attributes: stopAttributes() }]);
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: 'dev_chatelet' }, h);
    expect(text(el)).toContain('Aucune ligne connue pour ces arrêts');
  });

  it('signale un arrêt introuvable au lieu de « Aucune ligne connue »', async () => {
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_vide'] }, hass());
    expect(text(el)).toContain('Arrêt introuvable : Appareil sans capteur');
    expect(text(el)).not.toContain('Aucune ligne connue');
  });

  it('signale un arrêt indisponible sans conclure à la place de ses lignes', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({ lines: [LINES.m14] }),
      },
      {
        entity_id: B,
        device: 'dev_gare_de_lyon',
        state: 'unavailable',
        attributes: stopAttributes({ stop_name: 'Gare de Lyon', lines: [LINES.rerB] }),
      },
    ]);
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      h
    );
    expect($(el, '.empty.problem')?.textContent).toContain(
      'Gare de Lyon : données PRIM indisponibles'
    );
    // Les lignes de l'arrêt exploitable restent affichées ; celles de l'arrêt
    // indisponible ne sont pas déclarées « normales ».
    expect($$(el, '.tl .lp').map((e) => e.textContent?.trim())).toEqual(['14']);

    const calm = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'], hide_normal: true },
      h
    );
    expect($(calm, '.empty.problem')).not.toBeNull();
    expect(text(calm)).not.toContain('Aucun incident');

    const alone = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_gare_de_lyon'] },
      h
    );
    expect($(alone, '.empty.problem')).not.toBeNull();
    expect(text(alone)).not.toContain('Trafic normal');
    expect(text(alone)).not.toContain('Aucune ligne connue');
  });

  it('reconstruit les lignes depuis les départs quand lines est absent', async () => {
    const attributes: Record<string, unknown> = stopAttributes({
      departures: [dep('m14', 3), dep('t3a', 5), dep('m14', 8)],
    });
    delete attributes.lines;
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', attributes }]);
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, h);
    expect($$(el, '.tl .lp').map((e) => e.textContent?.trim())).toEqual(['14', 'T3a']);
  });

  it('getStubConfig et formulaire', () => {
    expect(IdfMobiliteTrafficCard.getStubConfig(hass())).toEqual({
      device_id: ['dev_chatelet'],
      theme: 'light',
    });
    expect(IdfMobiliteTrafficCard.getStubConfig(undefined)).toMatchObject({ device_id: [] });
    expect(JSON.stringify(IdfMobiliteTrafficCard.getConfigForm().schema)).toContain(
      '"hide_normal"'
    );
  });

  it('« État inconnu » quand les messages d’une ligne n’ont pas pu être récupérés', async () => {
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
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, h);
    expect($$(el, '.st').map((e) => e.textContent?.trim())).toEqual([
      'Trafic normal',
      'État inconnu',
    ]);
    // hide_normal ne masque pas une ligne dont l'état est inconnu.
    const calm = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'], hide_normal: true },
      h
    );
    expect($$(calm, '.st').map((e) => e.textContent?.trim())).toEqual(['État inconnu']);
    expect(text(calm)).not.toContain('PrimError');
  });

  it('l’état publié par ligne (contrat v1) prime sur la déduction', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          lines: [{ ...LINES.m14, traffic_status: 'warn' }],
          messages: [msg(['m14'], { severity: 'information' })],
        }),
      },
    ]);
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, h);
    expect($(el, '.st.warn')?.textContent?.trim()).toBe('Trafic perturbé');
  });

  it('signale un arrêt dont l’interrogation est suspendue', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          polling: false,
          last_update: '2026-12-12T08:30:00+00:00',
          lines: [LINES.m14],
        }),
      },
    ]);
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, h);
    expect($(el, '.empty.state')?.textContent).toContain('interrogation suspendue');
    expect($$(el, '.tl')).toHaveLength(1);
    const fresh = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({ polling: false, lines: [LINES.m14] }),
      },
    ]);
    const ok = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, fresh);
    expect($(ok, '.empty.state')).toBeNull();
  });

  it('synchronisation désactivée : un seul bandeau neutre, sans ligne par arrêt', async () => {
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
          last_update: '2026-12-12T08:45:00+00:00',
          lines: [LINES.m14],
        }),
      },
      {
        entity_id: 'sensor.arret_demo_b_prochain_depart',
        device: 'dev_gare_de_lyon',
        attributes: stopAttributes({
          ...off,
          stop_name: 'Gare de Lyon',
          last_update: '2026-12-12T08:30:00+00:00',
          lines: [LINES.rerB],
        }),
      },
    ]);
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      h
    );
    expect($$(el, '.empty.sync-off').map((e) => e.textContent)).toEqual([
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données de 09:30)',
    ]);
    expect($$(el, '.empty')).toHaveLength(1);
    expect(text(el)).not.toContain('interrogation suspendue');
    expect($$(el, '.tl')).toHaveLength(2);
    // Taille : deux lignes et un bandeau.
    expect(el.getCardSize()).toBe(1 + Math.ceil(3 * 0.8));
  });

  it('garde le nœud de chaque ligne quand la liste se décale (focus)', async () => {
    const h = hass([msg(['t3a']), msg(['bus'])]);
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'], hide_normal: true },
      h
    );
    const busButton = $$(el, '.tl button').find((b) => b.textContent?.includes('1001'));
    expect(busButton).toBeDefined();
    // Le message du tram disparaît : la ligne de bus remonte d'un cran.
    el.hass = hass([msg(['bus'])]);
    await el.updateComplete;
    const buttons = $$(el, '.tl button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toBe(busButton);
  });

  it('getCardSize suit le nombre de lignes affichées', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass()
    );
    expect(el.getCardSize()).toBe(1 + Math.ceil(4 * 0.8));
    expect(document.createElement('idf-mobilite-traffic-card').getCardSize()).toBe(3);
  });

  it('getCardSize se calcule sans rendu, bandeaux compris', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const el = document.createElement('idf-mobilite-traffic-card');
    el.setConfig({ type: 'custom:idf-mobilite-traffic-card', device_id: ['dev_chatelet'] });
    el.hass = hass();
    // Trois lignes, aucun bandeau.
    expect(el.getCardSize()).toBe(1 + Math.ceil(3 * 0.8));
    el.setConfig({
      type: 'custom:idf-mobilite-traffic-card',
      device_id: ['dev_chatelet', 'dev_vide'],
    });
    // Trois lignes et le bandeau « Arrêt introuvable ».
    expect(el.getCardSize()).toBe(1 + Math.ceil(4 * 0.8));
  });

  it('signale un relevé périmé, comme les autres cartes', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          lines: [LINES.m14],
          last_update: '2026-12-12T08:00:00+00:00',
        }),
      },
    ]);
    const el = await mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, h);
    expect($(el, '.empty.stale')?.textContent).toBe('Données de 09:00 : mise à jour en échec');
    expect($$(el, '.tl')).toHaveLength(1);
  });

  it('l’éditeur refuse un device_id en chaîne et annonce hide_normal à faux', () => {
    const form = IdfMobiliteTrafficCard.getConfigForm();
    expect(() => form.assertConfig?.({ type: 'x', device_id: 'dev_chatelet' })).toThrow('liste');
    const fields = form.schema.flatMap((s) => s.schema ?? [s]);
    expect(fields.find((f) => f.name === 'hide_normal')?.default).toBe(false);
  });

  it('déplie au plus cinq messages par ligne, puis la suite à la demande', async () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      msg(['t3a'], {
        id: `m${i}`,
        category: i === 0 ? 'equipment' : null,
        scope: i === 1 ? 'stop' : 'line',
      })
    );
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'] },
      hass(many)
    );
    await click(el, '.tl button.toggle');
    expect($$(el, 'ul.messages li')).toHaveLength(5);
    expect($(el, 'ul.messages li .msg-icon')?.getAttribute('icon')).toBe(
      'mdi:elevator-passenger-off'
    );
    expect($$(el, 'ul.messages li .scope').map((s) => s.textContent)).toEqual(['À cet arrêt']);
    await click(el, 'button.more');
    expect($$(el, 'ul.messages li')).toHaveLength(7);
    expect(el.getGridOptions()).toEqual({ columns: 12, min_columns: 4, rows: 'auto' });
  });
});

describe('carte état du trafic : relevés et messages expirés', () => {
  const SYNC_OFF = {
    polling: false,
    interest: 'suspended',
    interest_reason: 'sync_off',
    sync_mode: 'off',
  };
  it('synchronisation désactivée sans relevé : pas de « Trafic normal » pour ses lignes', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'] },
      makeHass([
        {
          entity_id: A,
          device: 'dev_chatelet',
          attributes: stopAttributes({
            ...SYNC_OFF,
            last_update: null,
            lines: [LINES.t3a, LINES.m14],
            messages: [msg(['t3a'])],
          }),
        },
      ])
    );
    expect($$(el, '.tl .st').map((e) => e.textContent?.trim())).toEqual([
      'État inconnu',
      'Trafic perturbé',
    ]);
    expect(text(el)).not.toContain('Trafic normal');
  });

  it('un message expiré ne compte plus et ne s’affiche plus', async () => {
    const old = msg(['t3a'], {
      id: 'fini',
      title: 'Ancien',
      valid_until: '2026-12-12T08:00:00+00:00',
    });
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'] },
      hass([old, msg(['bus'], { title: 'Actuel' })])
    );
    expect($$(el, '.tl .st').map((e) => e.textContent?.trim())).toEqual([
      'Trafic normal',
      'Trafic normal',
      'Trafic perturbé',
    ]);
    expect(text(el)).not.toContain('Ancien');
    expect($$(el, '.tl button')).toHaveLength(1);
  });
});
