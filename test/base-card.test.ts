import { describe, expect, it, vi } from 'vitest';
import { LOADING_MS, TICK_MS, msToNextTick } from '../src/core/base-card';
import { makeHass } from './fixtures/hass';
import { dep, msg, stopAttributes } from './fixtures/data';
import { $, $$, click, mountCard, text } from './fixtures/mount';

const A = 'sensor.arret_demo_prochain_depart';
const hass = (attributes: Record<string, unknown> = {}) =>
  makeHass([{ entity_id: A, device: 'dev_chatelet', attributes: stopAttributes(attributes) }]);

describe('socle des cartes', () => {
  it.each(['dark', 'light', 'ha'])('applique le thème %s', async (theme) => {
    const el = await mountCard(
      'idf-mobilite-board-card',
      { device_id: 'dev_chatelet', theme },
      hass()
    );
    expect($(el, 'ha-card')?.className).toBe(`theme-${theme}`);
  });

  it('un thème inconnu ou absent retombe sur dark', async () => {
    const el = await mountCard(
      'idf-mobilite-board-card',
      { device_id: 'dev_chatelet', theme: 'fuchsia' },
      hass()
    );
    expect($(el, 'ha-card')?.className).toBe('theme-dark');
    const none = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, hass());
    expect($(none, 'ha-card')?.className).toBe('theme-dark');
  });

  it('demande un arrêt quand rien n’est configuré', async () => {
    const el = await mountCard('idf-mobilite-board-card', {}, hass());
    expect(text(el)).toContain("Choisissez un arrêt dans l'éditeur de la carte.");
  });

  it('refuse une configuration invalide', () => {
    const el = document.createElement('idf-mobilite-board-card');
    // Reflect.apply contourne le type exprès : Home Assistant passe ce qu'il lit dans le YAML.
    expect(() => Reflect.apply(Reflect.get(el, 'setConfig'), el, [null])).toThrow(
      'Configuration invalide'
    );
    expect(() =>
      Reflect.apply(Reflect.get(el, 'setConfig'), el, [
        { type: 'x', entities: 'sensor.arret_demo' },
      ])
    ).toThrow('« entities » doit être une liste');
  });

  it('sans hass, rend une carte vide de la hauteur attendue', async () => {
    const el = document.createElement('idf-mobilite-board-card');
    el.setConfig({ type: 'custom:idf-mobilite-board-card', device_id: ['dev_chatelet'] });
    document.body.appendChild(el);
    await el.updateComplete;
    const card = $(el, 'ha-card');
    expect(card?.classList.contains('skeleton')).toBe(true);
    expect(card?.getAttribute('style')).toBe(`min-height: ${el.getCardSize() * 50}px`);
    expect(card?.textContent?.trim()).toBe('');
  });

  it('déclare la langue française et ne rend pas de titre vide', async () => {
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, hass());
    expect($(el, 'ha-card')?.getAttribute('lang')).toBe('fr');
    // Pas de titre par défaut, mais l'horloge : l'en-tête est là, sans <h2>.
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    expect($(el, 'h2')).toBeNull();
    const titled = await mountCard(
      'idf-mobilite-board-card',
      { device_id: 'dev_chatelet', title: 'Départs' },
      hass()
    );
    expect($(titled, 'h2.title')?.textContent).toBe('Départs');
  });

  it('annonce l’état du trafic de chaque arrêt, jamais les horaires', async () => {
    const h = hass({ departures: [dep('m14', 5)] });
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, h);
    const live = $(el, '[aria-live="polite"]');
    expect(live?.textContent).toBe('Châtelet - Les Halles : Trafic normal');
    el.hass = {
      ...h,
      states: {
        ...h.states,
        [A]: {
          ...h.states[A]!,
          attributes: stopAttributes({ departures: [dep('m14', 4)], messages: [msg(['m14'])] }),
        },
      },
    };
    await el.updateComplete;
    expect(live?.textContent).toBe('Châtelet - Les Halles : Trafic perturbé');
    expect(live?.textContent).not.toContain('min');
  });

  it('annonce une interruption démentie par un passage temps réel comme le bandeau', async () => {
    const h = hass({
      departures: [dep('m14', 5)],
      messages: [msg(['m14'], { effect: 'NO_SERVICE' })],
    });
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, h);
    expect($(el, '.banner button')?.textContent).toContain('Perturbations sur');
    expect($(el, '[aria-live="polite"]')?.textContent).toBe(
      'Châtelet - Les Halles : Interruption partielle'
    );
  });

  it('« Chargement… » la première minute pour un capteur pas encore chargé', async () => {
    const h = makeHass([{ entity_id: A, device: 'dev_chatelet', unloaded: true }]);
    const el = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, h, {
      timers: true,
    });
    expect(text(el)).toContain('Chargement…');
    expect(text(el)).not.toContain('indisponibles');
    vi.advanceTimersByTime(LOADING_MS);
    await el.updateComplete;
    expect(text(el)).toContain('Données PRIM indisponibles');
  });

  it('prévient une fois en console d’un contrat plus récent, et rend quand même', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const h = hass({ contract_version: 2, departures: [dep('m14', 5)] });
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, h);
    await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, h);
    expect($$(el, '.row')).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('affiche un message plutôt qu’une carte vide quand le rendu lève', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const h = hass();
    // Un registre empoisonné : la résolution lève en le parcourant.
    Object.defineProperty(h, 'entities', {
      get: () => {
        throw new Error('registre illisible');
      },
    });
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, h);
    expect(text(el)).toContain("La carte n'a pas pu s'afficher");
    expect($(el, 'ha-card')).not.toBeNull();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('oublie les capteurs suivis quand le rendu lève', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, hass());
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- resolvedIds est privé : c'est l'état que le filet doit remettre à zéro, invisible dans le DOM.
    const ids = () => (el as unknown as { resolvedIds: string[] }).resolvedIds;
    expect(ids()).toEqual([A]);
    const h = hass();
    Object.defineProperty(h, 'entities', {
      get: () => {
        throw new Error('registre illisible');
      },
    });
    el.setConfig({ type: 'custom:idf-mobilite-board-card', device_id: 'dev_chatelet' });
    el.hass = h;
    await el.updateComplete;
    expect(text(el)).toContain("La carte n'a pas pu s'afficher");
    expect(ids()).toEqual([]);
    error.mockRestore();
  });

  it('ignore un hass neuf qui ne change pas les capteurs suivis', async () => {
    const h = hass({ departures: [dep('m14', 5)] });
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, h);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- render est protégé : l'espionner demande de le nommer hors du type, et c'est le seul moyen de vérifier qu'un repeint n'a PAS eu lieu (le DOM serait identique dans les deux cas).
    const render = vi.spyOn(el as unknown as { render(): unknown }, 'render');
    el.hass = {
      ...h,
      states: { ...h.states, 'sensor.autre': { ...h.states[A]!, entity_id: 'sensor.autre' } },
    };
    await el.updateComplete;
    expect(render).not.toHaveBeenCalled();

    const next = {
      ...h,
      states: {
        ...h.states,
        [A]: { ...h.states[A]!, attributes: stopAttributes({ departures: [dep('m14', 9)] }) },
      },
    };
    el.hass = next;
    await el.updateComplete;
    expect(render).toHaveBeenCalled();
    expect($(el, '.time')?.textContent).toBe('9min');
  });

  it('repeint quand le registre change', async () => {
    const h = hass();
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_vide' }, h);
    expect(text(el)).toContain('Arrêt introuvable');
    const withSensor = makeHass([
      {
        entity_id: A,
        device: 'dev_vide',
        attributes: stopAttributes({ departures: [dep('m14', 5)] }),
      },
    ]);
    el.hass = withSensor;
    await el.updateComplete;
    expect($$(el, '.row')).toHaveLength(1);
  });

  it('rafraîchit le compte à rebours toutes les 15 s et s’arrête au détachement', async () => {
    const h = hass({ departures: [dep('m14', 5)] });
    const el = await mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, h, {
      timers: true,
    });
    expect($(el, '.time')?.textContent).toBe('5min');
    // Un tour tous les quarts de minute, recalé sur l'heure murale à chaque tour.
    vi.advanceTimersByTime(TICK_MS * 8); // deux minutes
    await el.updateComplete;
    expect($(el, '.time')?.textContent).toBe('3min');
    expect(vi.getTimerCount()).toBe(1);
    el.remove();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('msToNextTick mène au prochain quart de minute de l’heure murale', () => {
    expect(msToNextTick(Date.UTC(2026, 11, 12, 9, 0, 45))).toBe(15_000);
    expect(msToNextTick(Date.UTC(2026, 11, 12, 9, 0, 50))).toBe(10_000);
    expect(msToNextTick(Date.UTC(2026, 11, 12, 9, 0, 7, 500))).toBe(7_500);
  });

  it('se recale sur l’heure murale après un saut d’horloge (veille)', async () => {
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, hass(), {
      timers: true,
    });
    // À 10:00:00, la minuterie vise 10:00:15. L'horloge murale saute de 40 s
    // (sortie de veille) avant qu'elle ne tombe : le tour tombe à 10:00:55
    // au mur, et le suivant doit viser 10:01:00 pile. Un intervalle fixe
    // aurait visé 10:01:10, et l'horloge aurait retardé de 10 s.
    vi.setSystemTime(Date.now() + 40_000);
    vi.advanceTimersByTime(TICK_MS);
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    vi.advanceTimersByTime(4_999);
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    vi.advanceTimersByTime(1);
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('10:01');
    expect(vi.getTimerCount()).toBe(1);
  });

  it('l’horloge change à la minute pile, pas jusqu’à 15 s plus tard', async () => {
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, hass(), {
      timers: true,
    });
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    // Rattache la carte à 10:00:50 : la minuterie doit viser 10:01:00.
    el.remove();
    vi.setSystemTime(Date.now() + 50_000);
    document.body.appendChild(el);
    vi.advanceTimersByTime(9_999);
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    vi.advanceTimersByTime(1);
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('10:01');
    el.remove();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('repeint quand le fuseau préféré change (locale ou config)', async () => {
    const h = hass({ departures: [dep('m14', 75)] });
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, h);
    expect($(el, '.clock-now')?.textContent).toBe('10:00');
    el.hass = { ...h, config: { time_zone: 'UTC' } };
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('09:00');
    el.hass = {
      ...h,
      config: { time_zone: 'UTC' },
      locale: { language: 'fr', time_zone: 'Asia/Tokyo' },
    };
    await el.updateComplete;
    expect($(el, '.clock-now')?.textContent).toBe('18:00');
  });

  it('repeint au retour d’un onglet masqué', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: [dep('m14', 5)] })
    );
    vi.setSystemTime(Date.now() + 3 * 60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    await el.updateComplete;
    expect($(el, '.time')?.textContent).toBe('2min');
  });

  it('ne repeint pas quand l’onglet devient masqué', async () => {
    const el = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet' },
      hass({ departures: [dep('m14', 5)] })
    );
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- render est protégé : l'espionner demande de le nommer hors du type, seul moyen de vérifier qu'un repeint n'a PAS eu lieu.
    const render = vi.spyOn(el as unknown as { render(): unknown }, 'render');
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await el.updateComplete;
    expect(render).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await el.updateComplete;
    expect(render).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });

  it('rendu robuste quand les attributs manquent ou sont de travers', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: {
          departures: [{ line_label: '14' }, null, 'x'],
          messages: [{}],
          lines: 'pas une liste',
        },
      },
    ]);
    const cards = await Promise.all([
      mountCard('idf-mobilite-board-card', { device_id: ['dev_chatelet'] }, h),
      mountCard('idf-mobilite-traffic-card', { device_id: ['dev_chatelet'] }, h),
      mountCard('idf-mobilite-next-card', { device_id: 'dev_chatelet' }, h),
    ]);
    for (const el of cards) {
      expect($(el, 'ha-card'), el.localName).not.toBeNull();
      expect(text(el), el.localName).not.toContain("n'a pas pu s'afficher");
    }
  });
});

describe('échappement', () => {
  const EVIL = '<img src=x onerror="alert(1)">';

  it('un texte hostile ne crée aucun élément, où qu’il apparaisse', async () => {
    const h = makeHass([
      {
        entity_id: A,
        device: 'dev_chatelet',
        attributes: stopAttributes({
          stop_name: EVIL,
          commune: EVIL,
          departures: [
            dep('m14', 3, {
              destination: EVIL,
              mission: EVIL,
              platform: EVIL,
              line_label: EVIL,
              color: 'red;background:url(x)',
            }),
          ],
          messages: [{ id: '1', severity: EVIL, title: EVIL, text: EVIL, lines: ['C01384'] }],
          lines: [{ line_id: 'C01384', line_label: EVIL, mode: 'metro', color: '#123' }],
        }),
      },
    ]);
    const board = await mountCard(
      'idf-mobilite-board-card',
      { device_id: ['dev_chatelet'], title: EVIL },
      h
    );
    await click(board, '.banner button');
    const traffic = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet'], title: EVIL },
      h
    );
    await click(traffic, '.tl button');
    const next = await mountCard(
      'idf-mobilite-next-card',
      { device_id: 'dev_chatelet', name: EVIL },
      h
    );

    for (const el of [board, traffic, next]) {
      expect(el.shadowRoot?.querySelector('img')).toBeNull();
      expect(text(el)).toContain(EVIL);
    }
    const lp = $(board, '.lp');
    if (!(lp instanceof HTMLElement)) throw new Error('indice de ligne absent');
    expect(lp.getAttribute('style')).not.toContain('url');
    expect(lp.style.getPropertyValue('--lc')).toBe('#6e6e6e');
    expect($(board, 'ul.messages li')?.className).toBe('information');
  });
});

describe('zone d’annonce sans relevé fiable', () => {
  it('synchronisation désactivée sans relevé : « État inconnu », pas « Trafic normal »', async () => {
    const off = { polling: false, interest: 'suspended', sync_mode: 'off', last_update: null };
    const el = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, hass(off));
    expect($(el, '[aria-live]')?.textContent).toBe('Châtelet - Les Halles : État inconnu');
    const on = await mountCard('idf-mobilite-board-card', { device_id: 'dev_chatelet' }, hass());
    expect($(on, '[aria-live]')?.textContent).toBe('Châtelet - Les Halles : Trafic normal');
  });
});
