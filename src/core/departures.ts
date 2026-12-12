import { isGone } from './time';
import type { Departure } from './types';

export type Layout = 'grouped' | 'list';

/** Une rangée du tableau : un passage, ou plusieurs de la même ligne vers la même destination. */
export interface BoardRow {
  first: Departure;
  departures: Departure[];
  /** Voies des passages affichés, sans doublon, jointes par « / ». */
  platforms: string;
}

/** Les passages encore à venir : ceux partis depuis plus d'une minute sont écartés. */
export const upcoming = (departures: Departure[], now: number): Departure[] =>
  departures.filter((d) => !isGone(d, now));

/** Entier borné, avec repli : une option YAML mal tapée ne doit pas vider la carte. */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

const platformsOf = (deps: Departure[]): string =>
  [...new Set(deps.map((d) => d.platform).filter((p): p is string => Boolean(p)))].join('/');

/**
 * Les rangées du tableau. En `grouped`, une rangée par couple
 * ligne + destination, dans l'ordre du premier passage, avec au plus
 * `perRow` horaires ; en `list`, une rangée par passage.
 */
export function boardRows(
  departures: Departure[],
  layout: Layout,
  max: number,
  perRow: number
): BoardRow[] {
  if (layout === 'list') {
    return departures
      .slice(0, max)
      .map((d) => ({ first: d, departures: [d], platforms: d.platform ?? '' }));
  }
  const groups = new Map<string, Departure[]>();
  for (const d of departures) {
    const key = `${d.line_id}|${d.destination}`;
    const list = groups.get(key);
    if (list) list.push(d);
    else groups.set(key, [d]);
  }
  const rows: BoardRow[] = [];
  for (const deps of groups.values()) {
    const shown = deps.slice(0, perRow);
    const first = shown[0];
    if (first) rows.push({ first, departures: shown, platforms: platformsOf(shown) });
    if (rows.length >= max) break;
  }
  return rows;
}

/** Indice de ligne comparable : minuscules, sans le préfixe « RER ». */
const normLine = (v: string): string =>
  v
    .trim()
    .toLowerCase()
    .replace(/^rer\s+/, '');

/**
 * Le filtre de la tuile : `line` compare l'indice (« T3a », « 14 », « RER B »
 * ou « B »), le nom ou l'identifiant de ligne ; `destination` cherche une
 * sous-chaîne, sans tenir compte de la casse.
 */
export function filterDepartures(
  departures: Departure[],
  line: unknown,
  destination: unknown
): Departure[] {
  const lineQ = typeof line === 'string' || typeof line === 'number' ? normLine(String(line)) : '';
  const destQ = typeof destination === 'string' ? destination.trim().toLowerCase() : '';
  return departures.filter(
    (d) =>
      (!lineQ ||
        [d.line_label, d.line_name, d.line_id].some((v) => v !== '' && normLine(v) === lineQ)) &&
      (!destQ || d.destination.toLowerCase().includes(destQ))
  );
}
