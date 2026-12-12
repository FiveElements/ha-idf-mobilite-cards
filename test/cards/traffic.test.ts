import { describe, expect, it } from 'vitest';
import { IdfMobiliteTrafficCard } from '../../src/cards/traffic';
import { makeHass } from '../fixtures/hass';
import { LINES, msg, stopAttributes } from '../fixtures/data';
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
    expect($(el, '.tl button')?.hasAttribute('disabled')).toBe(true);
  });

  it('les quatre statuts', async () => {
    const el = await mountCard(
      'idf-mobilite-traffic-card',
      { device_id: ['dev_chatelet', 'dev_gare_de_lyon'] },
      hass(
        [msg(['t3a'], { severity: 'information' }), msg(['bus'])],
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
    expect($$(el, '.tl button')[index]?.getAttribute('aria-expanded')).toBe('false');
    await click(el, '.tl button', index);
    expect($$(el, '.tl button')[index]?.getAttribute('aria-expanded')).toBe('true');
    expect($$(el, 'ul.messages li')).toHaveLength(1);
    expect($(el, '.msg-title')?.textContent).toBe('Travaux');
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
});
