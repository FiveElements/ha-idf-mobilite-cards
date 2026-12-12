import { describe, expect, it } from 'vitest';
import { render, type TemplateResult } from 'lit';
import { parseDeparture, parseLine, parseMessage } from '../src/core/parse';
import { lineName, messageList, modeOf, picto, timeCell } from '../src/core/ui/parts';
import { LINES, NOW, dep, msg, type LineKey } from './fixtures/data';

const mount = (tpl: TemplateResult): HTMLElement => {
  const host = document.createElement('div');
  render(tpl, host);
  return host;
};

describe('pictogrammes', () => {
  it.each([
    ['m14', 'metro', 'Métro ligne 14', 'M'],
    ['rerB', 'rer', 'RER ligne B', 'RER'],
    ['t3a', 'tram', 'Tramway ligne T3a', 'T'],
    ['bus', 'icon', 'Bus ligne 1001', ''],
    ['transilien', 'icon', 'Train ligne P', ''],
    ['cable', 'icon', 'Transport par câble ligne C1', ''],
  ] as [LineKey, string, string, string][])(
    '%s : pictogramme %s et nom lu « %s »',
    (key, cls, name, letters) => {
      const line = parseLine(LINES[key]);
      const host = mount(picto(line));
      expect(host.querySelector('.picto')?.getAttribute('aria-label')).toBe(name);
      expect(host.querySelector(`.mp.${cls}`)).not.toBeNull();
      expect(host.querySelector('.mp')?.textContent?.trim()).toBe(letters);
      expect(lineName(line)).toBe(name);
    }
  );

  it('le pictogramme et le nom lu viennent de la même table', () => {
    const train = parseLine(LINES.transilien);
    expect(modeOf(train)).toEqual({ cls: 'icon', label: 'Train', icon: 'mdi:train' });
    expect(modeOf(parseLine({ ...LINES.cable, mode: 'funicular' })).label).toBe(
      'Transport par câble'
    );
  });

  it('un indice sans couleur de texte prend noir ou blanc selon le fond', () => {
    const host = mount(picto(parseLine({ ...LINES.bus, color: '#FFCD00', text_color: '' })));
    const lp = host.querySelector<HTMLElement>('.lp');
    expect(lp?.style.getPropertyValue('--lt')).toBe('#000000');
  });
});

const cell = (raw: Record<string, unknown>, opts = {}) =>
  mount(timeCell(parseDeparture(raw), NOW, 'Europe/Paris', opts));

describe('colonne temps', () => {
  it('horaire théorique : titre et texte lu', () => {
    const host = cell(dep('bus', 7, { realtime: false }));
    expect(host.querySelector('.time')?.getAttribute('title')).toBe('horaire théorique');
    expect(host.querySelector('.sr-only')?.textContent).toBe(', horaire théorique');
  });

  it('horaire en temps réel : ni titre ni texte caché', () => {
    const host = cell(dep('bus', 7));
    expect(host.querySelector('.time')?.hasAttribute('title')).toBe(false);
    expect(host.querySelector('.sr-only')).toBeNull();
    expect(host.querySelector('.time')?.textContent).toBe('7min');
  });

  it('retard : pastille en ligne, lue avec son unité et l’horaire prévu', () => {
    const host = cell(dep('rerB', 8, { delay: 3, aimed: '2026-12-12T09:05:00Z' }));
    const delay = host.querySelector('.delay');
    expect(delay?.textContent).toBe('+3');
    expect(delay?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.sr-only')?.textContent).toBe(', 3 min de retard, prévu à 10:05');
    // La pastille est hors de l'élément qui pulse.
    expect(host.querySelector('.time .delay')).toBeNull();
  });

  it('pas de pastille à côté de « À quai »', () => {
    const host = cell(dep('rerB', 1, { at_stop: true, delay: 3, aimed: '2026-12-12T09:00:00Z' }));
    expect(host.querySelector('.time.blink')?.textContent).toBe('À quai');
    expect(host.querySelector('.delay')).toBeNull();
  });

  it('horaire inconnu : le tiret est masqué, « horaire inconnu » est lu', () => {
    const host = cell(dep('m14', 5, { expected: null }));
    expect(host.querySelector('[aria-hidden="true"]')?.textContent).toBe('—');
    expect(host.querySelector('.sr-only')?.textContent).toBe('horaire inconnu');
  });

  it('passage trop juste à pied : atténué et dit en texte', () => {
    const host = cell(dep('bus', 7), { late: true });
    expect(host.querySelector('.tc')?.classList.contains('late')).toBe(true);
    expect(host.querySelector('.time')?.textContent).toBe('7min');
    expect(host.querySelector('.sr-only')?.textContent).toBe(', trop tard pour partir à pied');
  });

  it('un statut ne passe jamais en style non actualisé', () => {
    const host = cell(dep('m14', 5, { status: 'cancelled' }), { stale: true });
    expect(host.querySelector('.time')?.classList.contains('theoretical')).toBe(false);
  });
});

describe('liste des messages', () => {
  it('la sévérité de chaque message est dite en texte, pas seulement par la couleur', () => {
    const host = mount(
      messageList([
        parseMessage(msg(['t3a'])),
        parseMessage(msg(['t3a'], { id: 'b', severity: 'information' })),
      ])
    );
    const items = [...host.querySelectorAll('ul.messages li')];
    expect(items.map((li) => li.querySelector('.sr-only')?.textContent)).toEqual([
      'Perturbation : ',
      'Information : ',
    ]);
    expect(items[0]?.querySelector('.msg-title')?.textContent).toBe('Travaux');
  });
});
