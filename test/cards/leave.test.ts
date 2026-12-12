import { describe, expect, it } from 'vitest';
import { IdfMobiliteLeaveCard, reachable } from '../../src/cards/leave';
import { parseDeparture } from '../../src/core/parse';
import { makeHass } from '../fixtures/hass';
import { LINES, NOW, dep, leaveAt, msg, stopAttributes } from '../fixtures/data';
import { $, $$, mountCard, text } from '../fixtures/mount';
import { baseStyles } from '../../src/core/ui/styles';

const TAG = 'idf-mobilite-leave-card';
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
const mount = (attributes: Record<string, unknown>, config: Record<string, unknown> = {}) =>
  mountCard(TAG, { device_id: 'dev_chatelet', ...config }, hass(attributes));

const WALK = { minutes: 8, distance_m: 580, margin: 2, warn_before: 5, source: 'estimate' };
const DEPS = [
  dep('m14', 16, { destination: 'Olympiades', platform: '2', leave_at: leaveAt(8) }),
  dep('t3a', 20, { destination: 'Porte de Vincennes', leave_at: leaveAt(12) }),
  dep('m14', 25, { destination: 'Saint-Denis Pleyel', leave_at: leaveAt(17) }),
  dep('m14', 31, { destination: 'Olympiades', leave_at: leaveAt(23) }),
];
/** Les styles propres à la carte, sans le socle qu'elle reprend. */
const OWN_CSS = [IdfMobiliteLeaveCard.styles]
  .flat()
  .filter((s) => s !== baseStyles)
  .map((s) => ('cssText' in s ? s.cssText : ''))
  .join('');
/** Le texte visible du compte à rebours, sans le texte réservé aux lecteurs d'écran. */
const visible = (el: HTMLElement): string =>
  [...($(el, '.count')?.childNodes ?? [])]
    .filter(
      (n) =>
        n.nodeType === Node.TEXT_NODE || (n instanceof Element && !n.classList.contains('sr-only'))
    )
    .map((n) => n.textContent ?? '')
    .join('')
    .trim();

/** Une carte dont le passage cible est à partir dans `n` min. */
const at = (n: number, walk: Record<string, unknown>) =>
  mount({ walk, departures: [dep('m14', n + 8, { leave_at: leaveAt(n) })] });

describe('carte « Partir maintenant »', () => {
  it('décompte jusqu’à l’heure conseillée du premier passage atteignable', async () => {
    const el = await mount({ walk: WALK, departures: DEPS });
    expect(visible(el)).toBe('Partir dans 8 min');
    expect($(el, '.advised')?.textContent?.trim()).toBe('Heure de départ conseillée : 10:08');
    expect($(el, '.lv-name')?.textContent).toBe('Châtelet - Les Halles');
    expect($(el, '.lv-walk')?.textContent?.trim()).toBe('8 min à pied (580 m)');
    expect($(el, '.trip .picto')?.getAttribute('aria-label')).toBe('Métro ligne 14');
    expect($(el, '.trip .dest')?.textContent).toBe('Olympiades');
    expect($(el, '.trip .plat')?.textContent).toBe('Voie 2');
    expect($(el, '.trip .time')?.textContent).toBe('16min');
    // Au-delà du seuil d'avertissement : pas d'alerte.
    expect($(el, '.target')).not.toBeNull();
    expect($(el, '.target.urgent')).toBeNull();
    expect($(el, '.count .sr-only')).toBeNull();
    // Deux passages suivants par défaut, avec leur heure de départ.
    const rows = $$(el, '.following li');
    expect(rows.map((r) => r.querySelector('.at')?.textContent)).toEqual([
      'partir à 10:12',
      'partir à 10:17',
    ]);
    expect(rows[0]?.querySelector('.picto')?.getAttribute('aria-label')).toBe('Tramway ligne T3a');
    expect(rows[0]?.querySelector('.dest')?.textContent).toBe('Porte de Vincennes');
  });

  it('bascule sur « Partez maintenant » à l’heure dite, et le reste toute la minute', async () => {
    const one = await mount({
      walk: WALK,
      departures: [dep('m14', 9, { leave_at: leaveAt(1) })],
    });
    expect(visible(one)).toBe('Partir dans 1 min');
    const now = await mount({
      walk: WALK,
      departures: [dep('m14', 8, { leave_at: leaveAt(0) })],
    });
    expect(visible(now)).toBe('Partez maintenant');
    // Une heure conseillée au début de la minute courante n'est pas passée.
    const edge = await mount({
      walk: WALK,
      departures: [dep('m14', 8, { leave_at: new Date(NOW).toISOString() })],
    });
    expect(visible(edge)).toBe('Partez maintenant');
    expect($(edge, '.advised')?.textContent?.trim()).toBe('Heure de départ conseillée : 10:00');
  });

  it('saute un passage dont l’heure conseillée est passée', async () => {
    const el = await mount({
      walk: WALK,
      departures: [
        dep('t3a', 6, { destination: 'Trop tard', leave_at: new Date(NOW - 1000).toISOString() }),
        dep('m14', 14, { destination: 'Olympiades', leave_at: leaveAt(6) }),
      ],
    });
    expect(visible(el)).toBe('Partir dans 6 min');
    expect($(el, '.trip .dest')?.textContent).toBe('Olympiades');
    expect(text(el)).not.toContain('Trop tard');
  });

  it('saute les passages supprimés, non desservis ou dépassés', async () => {
    const el = await mount(
      {
        walk: WALK,
        departures: [
          dep('m14', -5, { destination: 'Parti', leave_at: leaveAt(3) }),
          dep('t3a', 10, { status: 'cancelled', destination: 'Supprimé', leave_at: leaveAt(3) }),
          dep('t3a', 11, { running: false, destination: 'Sans montée', leave_at: leaveAt(4) }),
          dep('m14', 15, { destination: 'Olympiades', leave_at: leaveAt(7) }),
        ],
      },
      { count: 4 }
    );
    expect(visible(el)).toBe('Partir dans 7 min');
    expect($(el, '.trip .dest')?.textContent).toBe('Olympiades');
    expect($(el, '.following')).toBeNull();
    for (const gone of ['Parti', 'Supprimé', 'Sans montée'])
      expect(text(el)).not.toContain(`${gone} `);
  });

  it('alerte au seuil walk.warn_before', async () => {
    const calm = await at(4, { ...WALK, warn_before: 3 });
    expect(visible(calm)).toBe('Partir dans 4 min');
    expect($(calm, '.target.urgent')).toBeNull();
    const urgent = await at(3, { ...WALK, warn_before: 3 });
    expect(visible(urgent)).toBe('Partir dans 3 min');
    expect($(urgent, '.target.urgent')).not.toBeNull();
    expect($(urgent, '.lv-alert')?.textContent?.trim()).toBe('Il est temps de partir');
    // Sans warn_before publié : 5 min.
    const { warn_before: _w, ...noWarn } = WALK;
    expect($(await at(5, noWarn), '.target.urgent')).not.toBeNull();
    const six = await at(6, noWarn);
    expect(visible(six)).toBe('Partir dans 6 min');
    expect($(six, '.target.urgent')).toBeNull();
    // « Partez maintenant » est toujours une alerte.
    expect($(await at(0, { ...WALK, warn_before: 0 }), '.target.urgent')).not.toBeNull();
  });

  it('sans marche ni heure conseillée : le trajet à pied n’est pas configuré', async () => {
    const el = await mount({ departures: [dep('m14', 5)] });
    expect(text(el)).toContain("Trajet à pied non configuré dans l'intégration");
    expect($(el, '.lv-name')?.textContent).toBe('Châtelet - Les Halles');
    expect($(el, '.target')).toBeNull();
    expect($(el, '.problem')).toBeNull();
  });

  it('marche publiée mais aucun passage atteignable', async () => {
    const el = await mount({ walk: WALK, departures: [dep('m14', 5)] });
    expect(text(el)).toContain('Aucun départ atteignable');
    expect($(el, '.lv-walk')?.textContent?.trim()).toBe('8 min à pied (580 m)');
    expect($(el, '.target')).toBeNull();
    const empty = await mount({ walk: WALK, departures: [] });
    expect(text(empty)).toContain('Aucun départ atteignable');
  });

  it('heure conseillée sans marche publiée, ou marche sans distance', async () => {
    const el = await mount({ departures: [dep('m14', 12, { leave_at: leaveAt(4) })] });
    expect(visible(el)).toBe('Partir dans 4 min');
    expect($(el, '.lv-walk')).toBeNull();
    const short = await mount({
      walk: { minutes: 8 },
      departures: [dep('m14', 12, { leave_at: leaveAt(4) })],
    });
    expect($(short, '.lv-walk')?.textContent?.trim()).toBe('8 min à pied');
    const distance = await mount({
      walk: { distance_m: 580 },
      departures: [dep('m14', 12, { leave_at: leaveAt(4) })],
    });
    expect($(distance, '.lv-walk')).toBeNull();
    expect(visible(distance)).toBe('Partir dans 4 min');
  });

  it('les heures suivent le fuseau du socle', async () => {
    const h = hass({ walk: WALK, departures: DEPS });
    h.config = { time_zone: 'America/New_York' };
    const el = await mountCard(TAG, { device_id: 'dev_chatelet' }, h);
    expect($(el, '.advised')?.textContent?.trim()).toBe('Heure de départ conseillée : 04:08');
    expect($(el, '.following .at')?.textContent).toBe('partir à 04:12');
    expect(visible(el)).toBe('Partir dans 8 min');
  });

  it.each(['dark', 'light', 'ha'] as const)('thème %s', async (theme) => {
    const el = await mount({ walk: WALK, departures: DEPS }, { theme });
    expect($(el, 'ha-card')?.classList.contains(`theme-${theme}`)).toBe(true);
    expect(visible(el)).toBe('Partir dans 8 min');
  });

  it('count : de 0 à 4 passages suivants', async () => {
    const none = await mount({ walk: WALK, departures: DEPS }, { count: 0 });
    expect($(none, '.following')).toBeNull();
    expect($(none, '.target')).not.toBeNull();
    const all = await mount({ walk: WALK, departures: DEPS }, { count: 9 });
    expect($$(all, '.following li')).toHaveLength(3);
  });

  it('bandeau d’état de la ligne du passage cible, s’il n’est pas normal', async () => {
    const theoretical = DEPS.map((d) => ({ ...d, realtime: false }));
    const el = await mount({
      walk: WALK,
      departures: theoretical,
      messages: [msg(['m14'], { effect: 'NO_SERVICE' })],
    });
    expect($(el, '.lstatus.stop')?.textContent?.trim()).toBe('Trafic interrompu');
    const published = await mount({
      walk: WALK,
      departures: DEPS,
      lines: [{ ...LINES.m14, traffic_status: 'warn' }],
    });
    expect($(published, '.lstatus.warn')?.textContent?.trim()).toBe('Trafic perturbé');
    const unknown = await mount({ walk: WALK, departures: DEPS, errors: ['C01384: PrimError'] });
    expect($(unknown, '.lstatus.info')?.textContent?.trim()).toBe('État inconnu');
    // Le tram a un message, mais le passage cible est un métro.
    const other = await mount({ walk: WALK, departures: DEPS, messages: [msg(['t3a'])] });
    expect($(other, '.lstatus')).toBeNull();
    expect($(other, '.target')).not.toBeNull();
  });

  it('bandeaux du socle : horaires non actualisés, interrogation suspendue', async () => {
    const stale = await mount({
      walk: WALK,
      departures: DEPS,
      errors: ['STIF:StopPoint:Q:00000:: PrimError'],
    });
    expect($(stale, '.empty.stale')).not.toBeNull();
    expect($(stale, '.trip .time')?.classList.contains('theoretical')).toBe(true);
    const off = await mount({
      walk: WALK,
      polling: false,
      last_update: '2026-12-12T08:30:00+00:00',
      departures: [],
    });
    expect(text(off)).toContain('Interrogation suspendue');
    expect(text(off)).not.toContain('Aucun départ atteignable');
  });

  it('synchronisation désactivée : bandeau neutre à la place de « Interrogation suspendue »', async () => {
    const el = await mount({
      ...SYNC_OFF,
      walk: WALK,
      last_update: '2026-12-12T08:30:00+00:00',
      departures: [],
    });
    expect($$(el, '.empty.sync-off').map((e) => e.textContent)).toEqual([
      'Synchronisation désactivée : horaires et messages ne sont pas actualisés (données de 09:30)',
    ]);
    expect(text(el)).not.toContain('Interrogation suspendue');
    expect(text(el)).not.toContain('Aucun départ atteignable');
    expect($(el, '.empty.stale')).toBeNull();
  });

  it('marche publiée sans minutes : « Temps de marche indisponible », pas une erreur', async () => {
    const unknown = await Promise.all(
      [{ minutes: null, distance_m: null }, { distance_m: 580 }].map((walk) =>
        mount({ walk, departures: [dep('m14', 12)] })
      )
    );
    for (const el of unknown) {
      expect($$(el, '.empty').map((e) => e.textContent)).toEqual(['Temps de marche indisponible']);
      expect(text(el)).not.toContain('Trajet à pied non configuré');
      expect($(el, '.problem')).toBeNull();
    }
    // Les heures conseillées publiées servent encore.
    const leave = await mount({
      walk: { minutes: null, distance_m: null },
      departures: [dep('m14', 12, { leave_at: leaveAt(4) })],
    });
    expect(visible(leave)).toBe('Partir dans 4 min');
    expect(text(leave)).toContain('Temps de marche indisponible');
    // Attribut absent ou nul : la configuration manque, comme avant.
    const absent = await Promise.all([
      mount({ departures: [dep('m14', 12)] }),
      mount({ walk: null, departures: [dep('m14', 12)] }),
    ]);
    for (const el of absent) {
      expect(text(el)).toContain("Trajet à pied non configuré dans l'intégration");
      expect(text(el)).not.toContain('Temps de marche indisponible');
    }
  });

  it('introuvable, indisponible, chargement', async () => {
    const missing = await mountCard(TAG, { device_id: 'dev_vide' }, hass());
    expect(text(missing)).toContain('Arrêt introuvable : Appareil sans capteur');
    const un = await mountCard(TAG, { device_id: 'dev_chatelet' }, hass({}, 'unavailable'));
    expect(text(un)).toContain('Données PRIM indisponibles');
    expect($(un, '.lv-name')?.textContent).toBe('Châtelet - Les Halles');
    const loading = await mountCard(
      TAG,
      { device_id: 'dev_chatelet' },
      makeHass([{ entity_id: A, device: 'dev_chatelet', unloaded: true }])
    );
    expect(text(loading)).toContain('Chargement…');
  });

  it('une liste d’appareils est ramenée au premier', async () => {
    const el = await mountCard(
      TAG,
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass({ walk: WALK, departures: DEPS })
    );
    expect($(el, '.lv-name')?.textContent).toBe('Châtelet - Les Halles');
    const empty = await mountCard(TAG, { device_id: [] }, hass());
    expect(text(empty)).toContain("Choisissez un arrêt dans l'éditeur de la carte.");
  });

  it('l’éditeur visuel refuse une liste et explique pourquoi', () => {
    const assertConfig = IdfMobiliteLeaveCard.getConfigForm().assertConfig;
    if (!assertConfig) throw new Error('assertConfig absent');
    expect(() => assertConfig({ type: 'x', device_id: ['dev_chatelet'] })).toThrow(
      'La carte « Partir maintenant » suit un seul arrêt'
    );
    expect(() => assertConfig({ type: 'x', device_id: 'dev_chatelet' })).not.toThrow();
  });

  it('stub, grille et formulaire', () => {
    expect(IdfMobiliteLeaveCard.getStubConfig(hass())).toEqual({
      device_id: 'dev_chatelet',
      count: 2,
      theme: 'dark',
    });
    expect(IdfMobiliteLeaveCard.getStubConfig(makeHass())).toMatchObject({ device_id: '' });
    const el = document.createElement(TAG);
    expect(el.getCardSize()).toBe(3);
    expect(el.getGridOptions()).toEqual({ columns: 6, min_columns: 4, rows: 'auto' });
    const form = IdfMobiliteLeaveCard.getConfigForm();
    expect(form.schema[0]).toMatchObject({
      selector: { device: { filter: { integration: 'idf_mobilite' }, multiple: false } },
    });
    const fields = form.schema.flatMap((s) => s.schema ?? [s]);
    expect(fields.find((f) => f.name === 'count')).toMatchObject({
      default: 2,
      selector: { number: { min: 0, max: 4 } },
    });
    expect(fields.find((f) => f.name === 'theme')?.default).toBe('dark');
    expect(fields.map((f) => f.name)).toContain('title');
  });

  it('reachable : heure illisible ou absente', () => {
    expect(reachable(parseDeparture({ leave_at: 'pas une date' }), NOW)).toBe(false);
    expect(reachable(parseDeparture({}), NOW)).toBe(false);
    expect(reachable(parseDeparture({ leave_at: leaveAt(2) }), NOW)).toBe(true);
  });
});

/** Une carte au seuil d'alerte de 3 min, dont l'heure conseillée est à `ms` de NOW. */
const leaveInMs = (ms: number) =>
  mount({
    walk: { ...WALK, warn_before: 3 },
    departures: [dep('m14', 12, { leave_at: new Date(NOW + ms).toISOString() })],
  });

describe('« Partir maintenant » : arrondi vers le haut', () => {
  it('« Partez maintenant » seulement à l’heure conseillée, comme l’intégration', async () => {
    const soon = await mount({
      walk: WALK,
      departures: [dep('m14', 8, { leave_at: new Date(NOW + 30_000).toISOString() })],
    });
    expect(visible(soon)).toBe('Partir dans 1 min');
    expect($(soon, '.target.urgent')).not.toBeNull();
    const due = await mount({
      walk: WALK,
      departures: [dep('m14', 8, { leave_at: new Date(NOW).toISOString() })],
    });
    expect(visible(due)).toBe('Partez maintenant');
  });

  it('l’alerte se compte en minutes arrondies vers le haut', async () => {
    const calm = await leaveInMs(3 * 60_000 + 30_000);
    expect(visible(calm)).toBe('Partir dans 4 min');
    expect($(calm, '.target.urgent')).toBeNull();
    const urgent = await leaveInMs(3 * 60_000);
    expect(visible(urgent)).toBe('Partir dans 3 min');
    expect($(urgent, '.target.urgent')).not.toBeNull();
  });

  it('passage cible non actualisé : compte à rebours, heure conseillée et passages suivants en style théorique, sans alerte', async () => {
    const departures = [dep('m14', 11, { leave_at: inMinutes(3) }), ...DEPS.slice(1)];
    const stale = await Promise.all(
      [
        { errors: ['STIF:StopPoint:Q:00000:: PrimError'] },
        { ...SYNC_OFF, last_update: '2026-12-12T08:30:00+00:00' },
      ].map((extra) => mount({ walk: WALK, departures, ...extra }))
    );
    for (const el of stale) {
      expect(visible(el)).toBe('Partir dans 3 min');
      expect($(el, '.count')?.classList.contains('theoretical')).toBe(true);
      expect($(el, '.count .sr-only')?.textContent).toBe(', horaire non actualisé');
      expect($(el, '.advised')?.classList.contains('theoretical')).toBe(true);
      expect($$(el, '.following .at').map((e) => e.classList.contains('theoretical'))).toEqual([
        true,
        true,
      ]);
      expect($(el, '.target.stale')).not.toBeNull();
      // Sous le seuil d'alerte, mais périmé : ni orange, ni pulsation, ni texte d'alerte.
      expect($(el, '.target.urgent')).toBeNull();
      expect($(el, '.lv-alert')).toBeNull();
    }
    // Relevé frais : le même passage est une alerte, en style temps réel.
    const fresh = await mount({ walk: WALK, departures });
    expect($(fresh, '.target.urgent')).not.toBeNull();
    expect($(fresh, '.count')?.classList.contains('theoretical')).toBe(false);
    expect($(fresh, '.advised')?.classList.contains('theoretical')).toBe(false);
    expect($(fresh, '.following .at')?.classList.contains('theoretical')).toBe(false);
  });

  it('l’alerte est doublée d’un texte visible et d’une icône, sans dépendre de la couleur', async () => {
    const urgent = await at(3, { ...WALK, warn_before: 3 });
    expect($(urgent, '.lv-alert')?.textContent?.trim()).toBe('Il est temps de partir');
    expect($(urgent, '.lv-alert ha-icon')?.getAttribute('icon')).toBe('mdi:alert-circle');
    expect($(urgent, '.lv-alert ha-icon')?.getAttribute('aria-hidden')).toBe('true');
    const calm = await at(4, { ...WALK, warn_before: 3 });
    expect(visible(calm)).toBe('Partir dans 4 min');
    expect($(calm, '.lv-alert')).toBeNull();
    // Le texte ne pulse pas : seul le compte à rebours pulse, hors mouvement réduit.
    expect(OWN_CSS).not.toMatch(/\.lv-alert[^{]*\{[^}]*animation/);
  });

  it('carte étroite : destination sur deux lignes, voie à la ligne, horaire jamais coupé', () => {
    const start = OWN_CSS.indexOf('@container (max-width: 300px)');
    expect(start).toBeGreaterThanOrEqual(0);
    const narrow = OWN_CSS.slice(start);
    expect(narrow).toMatch(/\.dest \{[^}]*white-space: normal;[^}]*-webkit-line-clamp: 2;/);
    expect(narrow).toMatch(/\.trip,\s*\.following li \{[^}]*flex-wrap: wrap;/);
    expect(narrow).toMatch(/\.plat \{[^}]*flex-basis: 100%;/);
    // L'horaire et l'heure de départ restent sur une ligne, à toute largeur.
    expect(OWN_CSS).toMatch(
      /\.trip \.tc,\s*\.following \.at \{[^}]*flex: none;[^}]*white-space: nowrap;/
    );
  });

  it('pictogrammes des passages suivants réduits par leurs dimensions, pas par une transformation', () => {
    expect(OWN_CSS).not.toContain('transform');
    expect(OWN_CSS).toMatch(/\.following \.mp,\s*\.following \.lp \{[^}]*height: 22px;/);
  });

  it('getCardSize suit count, le titre, le bandeau de ligne et celui de synchronisation', async () => {
    const el = document.createElement(TAG);
    el.setConfig({ type: 'x', device_id: 'dev_chatelet' });
    expect(el.getCardSize()).toBe(1 + 2 + Math.ceil(2 * 0.8));
    el.setConfig({ type: 'x', device_id: 'dev_chatelet', count: 0, title: 'Maison' });
    expect(el.getCardSize()).toBe(1 + 1 + 2);
    const calm = await mount({ walk: WALK, departures: DEPS });
    expect(calm.getCardSize()).toBe(1 + 2 + Math.ceil(2 * 0.8));
    // Synchronisation désactivée et ligne perturbée : un bandeau chacun.
    const busy = await mount({
      ...SYNC_OFF,
      walk: WALK,
      last_update: '2026-12-12T08:30:00+00:00',
      departures: DEPS,
      messages: [msg(['m14'])],
    });
    expect($(busy, '.lstatus')).not.toBeNull();
    expect($(busy, '.empty.sync-off')).not.toBeNull();
    expect(busy.getCardSize()).toBe(1 + 2 + Math.ceil(2 * 0.8) + 2);
    // Un seul passage suivant atteignable : une seule rangée comptée.
    const one = await mount({ walk: WALK, departures: DEPS.slice(0, 2) }, { count: 4 });
    expect(one.getCardSize()).toBe(1 + 2 + 1);
  });

  it('l’éditeur nomme count « Passages suivants affichés »', () => {
    const form = IdfMobiliteLeaveCard.getConfigForm();
    expect(form.computeLabel({ name: 'count' })).toBe('Passages suivants affichés');
    expect(form.computeLabel({ name: 'theme' })).toBe('Style');
  });
});
