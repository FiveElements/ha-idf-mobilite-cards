import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { VERSION } from '../src/index';
import { DOCS, defineCard } from '../src/core/registry';

describe('enregistrement', () => {
  it('définit les trois balises et les annonce au sélecteur de cartes', () => {
    for (const tag of [
      'idf-mobilite-board-card',
      'idf-mobilite-traffic-card',
      'idf-mobilite-next-card',
    ]) {
      expect(customElements.get(tag), tag).toBeDefined();
      expect(window.customCards?.find((c) => c.type === tag)).toMatchObject({
        preview: true,
        documentationURL: DOCS,
      });
    }
    expect(window.customCards?.[0]?.name).toBe('IDF Mobilités — Prochains départs');
  });

  it('une seconde copie ne redéfinit rien et prévient en console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const before = window.customCards?.length;
    defineCard('idf-mobilite-board-card', class extends HTMLElement {}, 'x', 'y');
    expect(warn).toHaveBeenCalled();
    expect(window.customCards?.length).toBe(before);
    warn.mockRestore();
  });

  it('la version annoncée est celle de package.json', () => {
    const pkg: unknown = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg).toMatchObject({ version: VERSION });
  });
});
