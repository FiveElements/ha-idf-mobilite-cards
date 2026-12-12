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
    expect(HARDCODED.test('event.currentTarget')).toBe(false);
  });
});

describe('garde : les cartes sont en lecture seule', () => {
  it("aucun fichier de src/ n'appelle de service ni n'écrit vers Home Assistant", () => {
    const FORBIDDEN = [
      /callService/,
      /callWS/,
      /callApi/,
      /sendMessage/,
      /\bfetch\s*\(/,
      /XMLHttpRequest/,
      /WebSocket/,
    ];
    for (const [file, body] of SRC()) {
      for (const re of FORBIDDEN) expect(re.test(body), `${file} : ${String(re)}`).toBe(false);
    }
  });

  it('le type HomeAssistant du projet ne déclare pas callService', () => {
    const types = readFileSync(join('src', 'core', 'ha-types.ts'), 'utf8');
    expect(types).toMatch(/interface HomeAssistant/);
    expect(/^\s*callService\s*\(/m.test(types)).toBe(false);
  });
});

describe('garde : aucun HTML brut', () => {
  it("src/ n'emploie ni unsafeHTML, ni unsafeSVG, ni unsafeCSS, ni innerHTML", () => {
    const FORBIDDEN = [
      /unsafeHTML/,
      /unsafeSVG/,
      /unsafeCSS/,
      /unsafeStatic/,
      /innerHTML/,
      /outerHTML/,
      /insertAdjacentHTML/,
      /document\.write/,
    ];
    for (const [file, body] of SRC()) {
      for (const re of FORBIDDEN) expect(re.test(body), `${file} : ${String(re)}`).toBe(false);
    }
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
