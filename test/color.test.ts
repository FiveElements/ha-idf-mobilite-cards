import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { lineTextColor, safeColor } from '../src/core/color';

describe('couleur du texte de l’indice', () => {
  it('garde la couleur publiée si elle est valide', () => {
    expect(lineTextColor('#123456', '#FFCD00')).toBe('#123456');
  });
  it('choisit noir ou blanc selon le fond quand elle manque', () => {
    expect(lineTextColor('', '#FFCD00')).toBe('#000000');
    expect(lineTextColor(undefined, '#82C8E6')).toBe('#000000');
    expect(lineTextColor('blanc', '#141b4d')).toBe('#ffffff');
    expect(lineTextColor(null, '#6e6e6e')).toBe('#ffffff');
    expect(lineTextColor(null, '#fff')).toBe('#000000');
  });
});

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
