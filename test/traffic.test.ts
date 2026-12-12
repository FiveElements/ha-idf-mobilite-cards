import { describe, expect, it } from 'vitest';
import { compareLines, messagesForLine, severityClass, trafficStatus } from '../src/core/traffic';
import { parseLine, parseMessage } from '../src/core/parse';
import { LINES, msg } from './fixtures/data';

const m = (extra: Record<string, unknown>) => parseMessage(msg(['t3a'], extra));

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
  it('interrompu si effect vaut NO_SERVICE, quelle que soit la sévérité', () => {
    expect(trafficStatus([m({ severity: 'information', effect: 'NO_SERVICE' })])).toMatchObject({
      key: 'stop',
      icon: 'mdi:close-octagon',
      label: 'Trafic interrompu',
    });
    expect(trafficStatus([m({ effect: 'REDUCED_SERVICE' })]).key).toBe('warn');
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
  });
  it('severityClass ramène toute valeur inconnue à information', () => {
    expect(severityClass('perturbation')).toBe('perturbation');
    expect(severityClass('commercial')).toBe('commercial');
    expect(severityClass('x y" onclick')).toBe('information');
  });
});
