import { describe, expect, it, vi } from 'vitest';
import { TICK_MS, msToNextMinute } from '../src/core/base-card';
import { makeHass } from './fixtures/hass';
import { dep, stopAttributes } from './fixtures/data';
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

  it('ne rend rien sans hass', async () => {
    const el = document.createElement('idf-mobilite-board-card');
    el.setConfig({ type: 'custom:idf-mobilite-board-card' });
    document.body.appendChild(el);
    await el.updateComplete;
    expect($(el, 'ha-card')).toBeNull();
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
    expect($(el, '.time')?.textContent).toContain('9');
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
    expect($(el, '.time')?.textContent).toContain('5');
    // NOW tombe pile sur une minute : le premier délai dure une minute
    // entière, puis l'intervalle de 15 s prend le relais.
    vi.advanceTimersByTime(60_000 + TICK_MS * 4); // deux minutes
    await el.updateComplete;
    expect($(el, '.time')?.textContent).toContain('3');
    expect(vi.getTimerCount()).toBe(1);
    el.remove();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('msToNextMinute mène au prochain changement de minute', () => {
    expect(msToNextMinute(Date.UTC(2026, 11, 12, 9, 0, 45))).toBe(15_000);
    expect(msToNextMinute(Date.UTC(2026, 11, 12, 9, 0, 0))).toBe(60_000);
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
    expect($(el, '.time')?.textContent).toContain('2');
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
