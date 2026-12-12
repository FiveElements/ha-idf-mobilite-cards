import { describe, expect, it } from 'vitest';
import {
  compareLines,
  lineFailed,
  lineStatus,
  messagesForLine,
  severityClass,
  stopStatus,
  trafficStatus,
  worst,
} from '../src/core/traffic';
import { parseDeparture, parseLine, parseMessage, parseStop } from '../src/core/parse';
import { LINES, dep, msg, stopAttributes } from './fixtures/data';

const m = (extra: Record<string, unknown>) => parseMessage(msg(['t3a'], extra));
const entity = (a: Record<string, unknown>) => ({
  entity_id: 'sensor.arret_demo_prochain_depart',
  state: 'unknown',
  attributes: stopAttributes(a),
  last_changed: '',
  last_updated: '',
});

describe('statut trafic', () => {
  it('normal sans message', () => {
    expect(trafficStatus([])).toEqual({
      key: 'ok',
      icon: 'mdi:check-circle',
      label: 'Trafic normal',
    });
  });
  it('information pour un message non perturbant', () => {
    expect(trafficStatus([m({ severity: 'information' })])).toMatchObject({
      key: 'info',
      label: 'Information',
    });
    expect(trafficStatus([m({ severity: 'commercial' })]).key).toBe('info');
  });
  it('perturbé pour une perturbation', () => {
    expect(trafficStatus([m({ severity: 'information' }), m({})])).toMatchObject({
      key: 'warn',
      label: 'Trafic perturbé',
    });
  });
  it('interrompu si effect vaut NO_SERVICE sur une perturbation', () => {
    expect(trafficStatus([m({ effect: 'NO_SERVICE' })])).toMatchObject({
      key: 'stop',
      icon: 'mdi:close-octagon',
      label: 'Trafic interrompu',
    });
    expect(trafficStatus([m({ effect: 'REDUCED_SERVICE' })]).key).toBe('warn');
  });
  it('un ascenseur hors service (NO_SERVICE, information) reste une information', () => {
    expect(trafficStatus([m({ severity: 'information', effect: 'NO_SERVICE' })]).key).toBe('info');
  });
  it('lit la catégorie du contrat v1 quand elle est publiée', () => {
    expect(trafficStatus([m({ severity: 'information', category: 'interrupted' })]).key).toBe(
      'stop'
    );
    expect(trafficStatus([m({ category: 'equipment', effect: 'NO_SERVICE' })]).key).toBe('info');
    expect(
      trafficStatus([m({ category: 'partially_interrupted', effect: 'NO_SERVICE' })]).key
    ).toBe('warn');
    expect(trafficStatus([m({ category: 'disrupted' })]).key).toBe('warn');
  });
  it('worst garde le plus grave', () => {
    expect(worst('info', 'warn')).toBe('warn');
    expect(worst('stop', 'ok')).toBe('stop');
    expect(worst('ok', 'unknown')).toBe('unknown');
  });
  it('stopStatus préfère l’état publié par l’intégration', () => {
    expect(stopStatus(parseStop(entity({ messages: [msg(['t3a'])] }))).key).toBe('warn');
    expect(stopStatus(parseStop(entity({ messages: [], traffic_status: 'stop' }))).key).toBe(
      'stop'
    );
  });
  it('lineStatus : état publié, état inconnu et interruption partielle', () => {
    const t3a = parseLine(LINES.t3a);
    const perturbation = [parseMessage(msg(['t3a']))];
    const cut = [parseMessage(msg(['t3a'], { effect: 'NO_SERVICE' }))];
    expect(lineStatus(t3a, perturbation).key).toBe('warn');
    expect(lineStatus({ ...t3a, traffic_status: 'info' }, perturbation).key).toBe('info');
    // Aucun message, mais leur récupération a échoué : pas « Trafic normal ».
    expect(lineStatus(t3a, [], [], ['C01391: PrimError'])).toMatchObject({
      key: 'unknown',
      label: 'État inconnu',
      icon: 'mdi:help-circle',
    });
    expect(lineStatus(t3a, [], [], ['C01384: PrimError']).key).toBe('ok');
    // Interrompu, mais un tram suivi en temps réel roule encore à l'arrêt.
    const running = [parseDeparture(dep('t3a', 2))];
    expect(lineStatus(t3a, cut, running)).toMatchObject({
      key: 'warn',
      label: 'Interruption partielle',
    });
    const theoretical = [parseDeparture(dep('t3a', 2, { realtime: false }))];
    expect(lineStatus(t3a, cut, theoretical).key).toBe('stop');
    const cancelled = [parseDeparture(dep('t3a', 2, { status: 'cancelled' }))];
    expect(lineStatus(t3a, cut, cancelled).key).toBe('stop');
  });
  it('lineFailed ne reconnaît que le préfixe exact de la ligne', () => {
    expect(lineFailed(['C01391: PrimError'], 'C01391')).toBe(true);
    expect(lineFailed(['C013910: PrimError'], 'C01391')).toBe(false);
    expect(lineFailed(['C01391: PrimError'], '')).toBe(false);
  });
  it('messagesForLine ne garde que les messages de la ligne', () => {
    const list = [parseMessage(msg(['t3a'])), parseMessage(msg(['m14']))];
    expect(messagesForLine(list, LINES.m14.line_id)).toHaveLength(1);
  });
  it('trie métro, train, tram, bus puis par indice naturel', () => {
    const lines = [LINES.bus, LINES.t3a, LINES.rerB, LINES.m14, LINES.cable].map(parseLine);
    // oxlint-disable-next-line unicorn/no-array-sort -- copie locale au test.
    expect(lines.sort(compareLines).map((l) => l.line_label)).toEqual([
      '14',
      'RER B',
      'T3a',
      '1001',
      'C1',
    ]);
    const two = parseLine({ ...LINES.m14, line_label: '2' });
    expect(compareLines(two, parseLine(LINES.m14))).toBeLessThan(0);
    // Le préfixe de réseau ne compte pas : « Transilien L » se range à L.
    const l = parseLine({ ...LINES.transilien, line_label: 'Transilien L' });
    const k = parseLine({ ...LINES.transilien, line_label: 'K' });
    expect(compareLines(k, l)).toBeLessThan(0);
  });
  it('severityClass ramène toute valeur inconnue à information', () => {
    expect(severityClass('perturbation')).toBe('perturbation');
    expect(severityClass('commercial')).toBe('commercial');
    expect(severityClass('x y" onclick')).toBe('information');
  });
});
