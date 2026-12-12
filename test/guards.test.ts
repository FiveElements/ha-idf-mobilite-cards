import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Les contraintes de AGENTS.md (« Ce que le projet ne fera jamais »), rendues
 * exécutables. Ce sont des vérifications de TEXTE : elles doublent ce que le
 * type garantit (`HomeAssistant` sans `callService`), elles ne le remplacent pas.
 */
const walk = (dir: string, exts: string[]): string[] => {
  let out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(walk(p, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
};

const read = (files: string[]) => files.map((f) => [f, readFileSync(f, 'utf8')] as const);
const SRC = () => read(walk('src', ['.ts', '.json']));
/** Une déclaration `callService` : méthode, propriété ou propriété optionnelle. */
const DECLARES_CALL_SERVICE = /^\s*callService\s*[:(?]/m;

describe("garde : aucun identifiant d'entité en dur", () => {
  // `button` et `text` sont absents exprès : `button.toggle` est un sélecteur
  // CSS des cartes, et les cartes ne lisent que des capteurs.
  const DOMAINS = [
    'sensor',
    'binary_sensor',
    'select',
    'switch',
    'number',
    'event',
    'input_boolean',
    'input_text',
    // Les domaines qui disent où se trouve quelqu'un : un identifiant de ce
    // genre dans le code serait aussi une donnée personnelle.
    'person',
    'device_tracker',
    'zone',
  ];
  // La sentinelle de fin refuse une suite en majuscule : `event.currentTarget`
  // est un accès de propriété, pas un identifiant d'entité.
  const HARDCODED = new RegExp(
    String.raw`\b(?:${DOMAINS.join('|')})\.[a-z0-9_]{2,}(?![A-Za-z0-9_])`
  );
  // Les identifiants ne sont utilisables que sous forme de chaîne : on ne
  // cherche que dans les littéraux, jamais dans le code nu.
  const STRINGS = /'([^']*)'|"([^"]*)"|`([^`]*)`/g;

  it('src/ ne contient aucun identifiant complet', () => {
    for (const [file, body] of SRC()) {
      const literals = file.endsWith('.json')
        ? [body]
        : [...body.matchAll(STRINGS)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
      for (const literal of literals) {
        const hit = literal.match(HARDCODED);
        expect(hit, `${file} contient « ${hit?.[0]} »`).toBeNull();
      }
    }
  });

  it('la garde attrape bien un identifiant', () => {
    expect(HARDCODED.test('sensor.arret_demo_prochain_depart')).toBe(true);
    expect(HARDCODED.test('person.demo')).toBe(true);
    expect(HARDCODED.test('device_tracker.telephone_demo')).toBe(true);
    expect(HARDCODED.test('zone.home')).toBe(true);
    expect(HARDCODED.test('event.currentTarget')).toBe(false);
  });
});

describe('garde : les cartes sont en lecture seule', () => {
  const FORBIDDEN = [
    /callService/,
    /callWS/,
    /callApi/,
    /sendMessage/,
    /subscribeMessage/,
    /subscribeEvents/,
    // `hass.connection` ouvre la connexion WebSocket : s'y abonner ou y écrire.
    /\.connection\b/,
    /\bfetch\s*\(/,
    /XMLHttpRequest/,
    /WebSocket/,
    // Les évènements par lesquels une carte demande au tableau de bord d'agir
    // (action d'appui, appel de service personnalisé).
    /hass-action/,
    /ll-custom/,
  ];

  it("aucun fichier de src/ n'appelle de service ni n'écrit vers Home Assistant", () => {
    for (const [file, body] of SRC()) {
      for (const re of FORBIDDEN) expect(re.test(body), `${file} : ${String(re)}`).toBe(false);
    }
  });

  it('la garde attrape bien un appel', () => {
    const CALLS = [
      'hass.callService("light", "turn_on")',
      'hass.connection.subscribeMessage(cb, msg)',
      'hass.connection.subscribeEvents(cb)',
      'this.hass.connection',
      "fireEvent(this, 'hass-action', {})",
      "new CustomEvent('ll-custom')",
    ];
    for (const call of CALLS)
      expect(
        FORBIDDEN.some((re) => re.test(call)),
        call
      ).toBe(true);
    expect(FORBIDDEN.some((re) => re.test('hass.states'))).toBe(false);
  });

  it('le type HomeAssistant du projet ne déclare pas callService', () => {
    const types = readFileSync(join('src', 'core', 'ha-types.ts'), 'utf8');
    expect(types).toMatch(/interface HomeAssistant/);
    expect(DECLARES_CALL_SERVICE.test(types)).toBe(false);
  });

  it('la garde du type attrape une méthode, une propriété ou une option', () => {
    expect(DECLARES_CALL_SERVICE.test('  callService(domain: string): void;')).toBe(true);
    expect(DECLARES_CALL_SERVICE.test('  callService: (domain: string) => void;')).toBe(true);
    expect(DECLARES_CALL_SERVICE.test('  callService?: (domain: string) => void;')).toBe(true);
    expect(DECLARES_CALL_SERVICE.test('  states: Record<string, HassEntity>;')).toBe(false);
  });
});

describe('garde : aucun HTML brut', () => {
  const FORBIDDEN = [
    /unsafeHTML/,
    /unsafeSVG/,
    /unsafeCSS/,
    /unsafeStatic/,
    /lit\/directives\/unsafe-(?:html|svg)/,
    /innerHTML/,
    /outerHTML/,
    /insertAdjacentHTML/,
    /setHTMLUnsafe/,
    /DOMParser/,
    /createContextualFragment/,
    /document\.write/,
    /\beval\s*\(/,
    /\bnew\s+Function\b/,
    // Une valeur du serveur dans un lien, une source, un cadre ou un
    // formulaire, guillemets ou non : `javascript:` passe l'échappement de
    // Lit, qui n'échappe que le texte.
    /\b(?:href|src|srcdoc|action|formaction)=["']?\$\{/,
    // Les retours à la ligne passent par `white-space: pre-line`.
    /<br\b/i,
  ];

  it("src/ n'emploie ni unsafeHTML, ni unsafeSVG, ni unsafeCSS, ni innerHTML", () => {
    for (const [file, body] of SRC()) {
      for (const re of FORBIDDEN) expect(re.test(body), `${file} : ${String(re)}`).toBe(false);
    }
  });

  it('la garde attrape bien une injection', () => {
    const SNIPPETS = [
      "import { unsafeHTML } from 'lit/directives/unsafe-html.js'",
      "import 'lit/directives/unsafe-svg.js'",
      'el.setHTMLUnsafe(text)',
      'new DOMParser().parseFromString(text)',
      'range.createContextualFragment(text)',
      'eval(text)',
      "new Function('return 1')",
      'html`<a href=${url}>`',
      'html`<iframe srcdoc=${page}>`',
      'html`<a href="${url}">`',
      "html`<img src='${url}'>`",
      'html`<form action=${url}>`',
      'html`<button formaction="${url}">`',
      'text.replace(/\\n/g, "<BR>")',
    ];
    for (const s of SNIPPETS)
      expect(
        FORBIDDEN.some((re) => re.test(s)),
        s
      ).toBe(true);
    expect(FORBIDDEN.some((re) => re.test('html`<span>${text}</span>`'))).toBe(false);
  });
});

describe('garde : aucun style lié hors des pictogrammes et du squelette', () => {
  // La couleur de ligne vient du serveur : seule `parts.ts` la pose, après
  // `safeColor`. Le socle ne lie que la hauteur du squelette, un nombre.
  const ALLOWED = [join('src', 'core', 'ui', 'parts.ts'), join('src', 'core', 'base-card.ts')];
  const STYLE_BINDING = [/\bstyle=(?:"[^"]*|'[^']*)?\$\{/, /styleMap/];

  it('src/ ne lie aucun attribut style hors de parts.ts et base-card.ts', () => {
    const files = SRC();
    expect(files.map(([f]) => f)).toEqual(expect.arrayContaining(ALLOWED));
    for (const [file, body] of files) {
      if (ALLOWED.includes(file)) continue;
      for (const re of STYLE_BINDING) expect(re.test(body), `${file} : ${String(re)}`).toBe(false);
    }
  });

  it('la garde attrape bien une liaison de style', () => {
    const SNIPPETS = [
      'html`<span style=${css}>`',
      'html`<span style="color: ${color}">`',
      "html`<span style='color: ${color}'>`",
      "import { styleMap } from 'lit/directives/style-map.js'",
    ];
    for (const s of SNIPPETS)
      expect(
        STYLE_BINDING.some((re) => re.test(s)),
        s
      ).toBe(true);
    expect(STYLE_BINDING.some((re) => re.test('html`<span class=${c} style="color: red">`'))).toBe(
      false
    );
  });
});

describe('garde : src/ ne dépend d’aucun module Node natif', () => {
  it("aucun fichier de src/ n'importe un module node:", () => {
    const NODE_IMPORT =
      /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*|\brequire\(\s*)['"]node:[a-z0-9/_-]+['"]/;
    for (const [file, body] of SRC()) expect(body.match(NODE_IMPORT), file).toBeNull();
  });
});

describe('garde : pas de minuterie dans une carte', () => {
  it('seul le socle pose des minuteries', () => {
    for (const [file, body] of read(walk(join('src', 'cards'), ['.ts']))) {
      expect(/setInterval|setTimeout/.test(body), file).toBe(false);
    }
  });
});
