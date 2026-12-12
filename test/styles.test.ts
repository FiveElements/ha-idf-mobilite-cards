import { describe, expect, it } from 'vitest';
import { baseStyles } from '../src/core/ui/styles';
import { IdfMobiliteCollectCard } from '../src/cards/collect';
import { IdfMobiliteLeaveCard } from '../src/cards/leave';

/**
 * Les contrastes des thèmes, calculés selon WCAG 2.x à partir des couleurs
 * écrites dans styles.ts. Le thème ha lit les variables de Home Assistant :
 * il est vérifié avec ses valeurs par défaut, claires et sombres.
 */
const CSS = baseStyles.cssText;

/** Les styles propres à une carte, sans le socle qu'elle reprend. */
const ownCss = (styles: unknown): string =>
  [styles]
    .flat()
    .filter((s) => s !== baseStyles)
    .map((s) => (s && typeof s === 'object' && 'cssText' in s ? String(s.cssText) : ''))
    .join('');

/** Le sélecteur, échappé pour une expression régulière. */
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Le bloc de règles d'un sélecteur exact, en début de ligne : `.st {` ne
 * doit pas trouver `.tl .st {`.
 */
const block = (selector: string): string => {
  const m = new RegExp(`^[ \\t]*(?=${escapeRe(selector)} \\{)`, 'm').exec(CSS);
  const at = m ? m.index + m[0].length : -1;
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return CSS.slice(at, CSS.indexOf('}', at));
};
const prop = (body: string, name: string): string | undefined =>
  new RegExp(`(?:^|[;{\\s])${name}:\\s*([^;]+);`).exec(body)?.[1]?.trim();

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => {
  const byte = (i: number): number => Number.parseInt(hex.slice(1 + i, 3 + i), 16);
  return [byte(0), byte(2), byte(4)];
};
const channel = (c: number): number => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const ratio = (a: Rgb, b: Rgb): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** color-mix(in srgb, a p, b) */
const mix = (a: Rgb, p: number, b: Rgb): Rgb => [
  a[0] * p + b[0] * (1 - p),
  a[1] * p + b[1] * (1 - p),
  a[2] * p + b[2] * (1 - p),
];

const dark = block('ha-card.theme-dark');
const light = block('ha-card.theme-light');
const ha = block('ha-card.theme-ha');

describe('contrastes des thèmes', () => {
  it('dark : le bleu information fait 3:1 sur le fond teinté du bandeau', () => {
    const info = rgb(prop(dark, '--idf-info') ?? '#000000');
    const bg = rgb(prop(dark, '--idf-bg') ?? '#000000');
    expect(ratio(info, mix(info, 0.14, bg))).toBeGreaterThanOrEqual(3);
  });

  it('un passage trop juste n’est plus estompé par l’opacité, mais atténué en couleur', () => {
    expect(CSS).not.toMatch(/\.tc\.late\s*\{[^}]*opacity/);
    const late = block('.tc.late .time');
    expect(prop(late, 'color')).toBe('var(--idf-muted)');
    // Annule l'opacité d'un horaire théorique : la couleur seule doit tenir 4,5:1.
    expect(prop(late, 'opacity')).toBe('1');
    for (const theme of [dark, light]) {
      const muted = rgb(prop(theme, '--idf-muted') ?? '#000000');
      expect(ratio(muted, rgb(prop(theme, '--idf-bg') ?? '#000000'))).toBeGreaterThanOrEqual(4.5);
    }
    // Thème ha : --secondary-text-color par défaut de Home Assistant.
    expect(prop(ha, '--idf-muted')).toBe('var(--secondary-text-color)');
    expect(ratio(rgb('#727272'), rgb('#ffffff'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgb('#9b9b9b'), rgb('#1c1c1c'))).toBeGreaterThanOrEqual(4.5);
  });

  it('ha : orange et vert sombres, lisibles sur une carte claire comme sombre', () => {
    for (const name of ['--idf-warn', '--idf-ok']) {
      const value = prop(ha, name);
      expect(value, name).toBe(prop(light, name));
      expect(ratio(rgb(value ?? '#ffffff'), rgb('#ffffff'))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(rgb(value ?? '#1c1c1c'), rgb('#1c1c1c'))).toBeGreaterThanOrEqual(3);
    }
  });

  it('Partir maintenant : le compte à rebours en alerte fait 3:1 (grand texte) dans les trois thèmes', () => {
    // Les styles propres à la carte, sans le socle qu'elle reprend.
    const own = [IdfMobiliteLeaveCard.styles]
      .flat()
      .filter((s) => s !== baseStyles)
      .map((s) => ('cssText' in s ? s.cssText : ''))
      .join('');
    // Grand texte gras (1,7 em, 900) : le seuil WCAG est 3:1.
    expect(own).toMatch(/\.count \{[^}]*font-size: 1\.7em;[^}]*font-weight: 900;/);
    expect(own).toMatch(/\.target\.urgent \.count \{\s*color: var\(--idf-warn\);/);
    for (const theme of [dark, light]) {
      const warn = rgb(prop(theme, '--idf-warn') ?? prop(block('ha-card'), '--idf-warn') ?? '');
      expect(ratio(warn, rgb(prop(theme, '--idf-bg') ?? '#000000'))).toBeGreaterThanOrEqual(3);
    }
    const haWarn = rgb(prop(ha, '--idf-warn') ?? '#ffffff');
    expect(ratio(haWarn, rgb('#ffffff'))).toBeGreaterThanOrEqual(3);
    expect(ratio(haWarn, rgb('#1c1c1c'))).toBeGreaterThanOrEqual(3);
    // L'alerte ne pulse que si l'utilisateur n'a pas demandé de mouvement réduit.
    const motion = own.indexOf('@media (prefers-reduced-motion: no-preference)');
    expect(motion).toBeGreaterThanOrEqual(0);
    expect(own.indexOf('animation')).toBeGreaterThan(motion);
  });

  it('collecte : jauge verte ou rouge, contour et pastilles de niveau à 3:1 sur le fond', () => {
    const base = block('ha-card');
    const colour = (theme: string, name: string): Rgb =>
      rgb(prop(theme, name) ?? prop(base, name) ?? '#000000');
    // Le remplissage de la jauge (vert, rouge en alerte), son contour et les
    // pastilles de niveau (bleu information, gris pour la pause).
    const NAMES = ['--idf-ok', '--idf-stop', '--idf-info'];
    for (const theme of [dark, light]) {
      const bg = rgb(prop(theme, '--idf-bg') ?? '#000000');
      for (const name of [...NAMES, '--idf-muted'])
        expect(ratio(colour(theme, name), bg), name).toBeGreaterThanOrEqual(3);
    }
    // Thème ha : sur la carte claire et la carte sombre par défaut ; le gris
    // est --secondary-text-color, vérifié plus haut à 4,5:1.
    for (const bg of ['#ffffff', '#1c1c1c']) {
      for (const name of NAMES) {
        expect(ratio(colour(ha, name), rgb(bg)), `${name} sur ${bg}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('collecte : la piste de la jauge a un contour visible', () => {
    const own = ownCss(IdfMobiliteCollectCard.styles);
    expect(own).toMatch(/\.gauge \{[^}]*border: 1px solid var\(--idf-muted\);/);
  });

  it('collecte : les niveaux sont une échelle neutre, sans couleur d’alerte', () => {
    const own = ownCss(IdfMobiliteCollectCard.styles);
    const rules = own.match(/\.lvl[^{]*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule).not.toMatch(/--idf-(stop|warn|ok|status)/);
    // Plein, à moitié plein, vide : la même teinte d'information.
    expect(own).toMatch(/\.lvl\.hot \.dot \{\s*background: var\(--idf-info\);/);
    expect(own).toMatch(
      /\.lvl\.warm \.dot \{\s*background: linear-gradient\(to top, var\(--idf-info\) 50%, transparent 50%\);/
    );
    expect(own).toMatch(
      /\.lvl\.hot \.dot,\s*\.lvl\.warm \.dot,\s*\.lvl\.cold \.dot \{\s*border-color: var\(--idf-info\);/
    );
    expect(own).toMatch(
      /\.lvl \.dot \{[^}]*border: 2px solid var\(--idf-muted\);[^}]*background: transparent;/
    );
  });

  it('synchronisation désactivée : bandeau neutre, pastille bleue à 3:1 dans les trois thèmes', () => {
    // Le texte garde la couleur du texte de la carte ; seule la pastille change, ni orange ni rouge.
    expect(prop(block('.empty.state'), 'color')).toBe('var(--idf-fg)');
    expect(prop(block('.empty.state.sync-off::before'), 'background')).toBe('var(--idf-info)');
    const base = block('ha-card');
    const info = (theme: string): Rgb =>
      rgb(prop(theme, '--idf-info') ?? prop(base, '--idf-info') ?? '');
    for (const theme of [dark, light]) {
      expect(ratio(info(theme), rgb(prop(theme, '--idf-bg') ?? '#000000'))).toBeGreaterThanOrEqual(
        3
      );
    }
    for (const bg of ['#ffffff', '#1c1c1c']) {
      expect(ratio(info(ha), rgb(bg)), bg).toBeGreaterThanOrEqual(3);
    }
  });

  it('ha : la couleur des statuts fait 4,5:1 sur une carte claire comme sombre', () => {
    const status = prop(ha, '--idf-status');
    const m =
      /^color-mix\(in srgb, var\(--error-color, (#[0-9a-f]{6})\) (\d+)%, var\(--primary-text-color\)\)$/.exec(
        status ?? ''
      );
    expect(m, status).not.toBeNull();
    const error = rgb(m?.[1] ?? '#ffffff');
    const p = Number(m?.[2]) / 100;
    // Texte et fond par défaut de Home Assistant, clairs puis sombres.
    expect(ratio(mix(error, p, rgb('#212121')), rgb('#ffffff'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(mix(error, p, rgb('#e1e1e1')), rgb('#1c1c1c'))).toBeGreaterThanOrEqual(4.5);
  });
});
