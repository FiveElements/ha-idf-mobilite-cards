import { describe, expect, it } from 'vitest';
import { t, tn } from '../src/localize';
import { reasonLabel } from '../src/cards/collect';

describe('catalogue', () => {
  it('rend la chaîne et remplace les variables', () => {
    expect(t('common.stop_missing', { ref: 'x' })).toBe('Arrêt introuvable : x');
    expect(t('common.planned_at', {})).toBe('Prévu à {time}');
  });
  it('rend le chemin pour une clé absente', () => {
    expect(t('nulle.part')).toBe('nulle.part');
    expect(t('common')).toBe('common');
  });
  it('ne lit que les clés propres du catalogue, jamais celles du prototype', () => {
    expect(t('constructor.name')).toBe('constructor.name');
    expect(t('common.constructor.name')).toBe('common.constructor.name');
    expect(reasonLabel('constructor.name')).toBe('Autre raison');
    expect(reasonLabel('habit')).toBe('Habitude');
  });
  it('accorde en nombre à la française', () => {
    expect(tn('board.perturbation', 1)).toBe('1 perturbation en cours');
    expect(tn('board.perturbation', 0)).toBe('0 perturbation en cours');
    expect(tn('board.info', 3)).toBe('3 informations trafic');
  });
});
