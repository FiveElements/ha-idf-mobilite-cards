import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { safeColor } from '../src/core/color';

describe('couleur de ligne', () => {
  it("n'accepte que l'hexadécimal strict", () => {
    expect(safeColor('#62259D', '#000')).toBe('#62259D');
    expect(safeColor(' #abc ', '#000')).toBe('#abc');
    expect(safeColor('red', '#000')).toBe('#000');
    expect(safeColor('#123456; background: url(x)', '#000')).toBe('#000');
    expect(safeColor(undefined, '#000')).toBe('#000');
  });

  it('ne rend jamais autre chose qu’un hexadécimal', () => {
    fc.assert(
      fc.property(fc.anything(), (v) => {
        expect(safeColor(v, '#000000')).toMatch(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i);
      })
    );
  });
});
