import { isGone, isRunning } from './time';
import type { Departure, StopData } from './types';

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
  // `Number('')` vaut 0 : une chaîne vide (`max_departures: ""`) doit prendre
  // la valeur par défaut, pas le minimum.
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

const platformsOf = (deps: Departure[]): string =>
  [...new Set(deps.map((d) => d.platform).filter((p): p is string => Boolean(p)))].join('/');

/**
 * Les horaires d'une rangée groupée : les `perRow` premiers, mais au moins un
 * passage qui roule s'il y en a un. Un jour de grève, « Supprimé Supprimé »
 * masquerait sinon le train suivant, qui circule.
 */
function shownOf(deps: Departure[], perRow: number): Departure[] {
  const shown = deps.slice(0, perRow);
  if (shown.some(isRunning)) return shown;
  const running = deps.slice(perRow).find(isRunning);
  return running ? [...shown.slice(0, perRow - 1), running] : shown;
}

/**
 * Les rangées du tableau. En `grouped`, une rangée par couple
 * ligne + destination, dans l'ordre du premier passage, avec au plus
 * `perRow` horaires ; en `list`, une rangée par passage.
 *
 * La ligne est identifiée par `line_id`, sinon par `line_ref` : deux lignes
 * inconnues du référentiel (`line_id` vide) vers la même destination ne
 * doivent pas fusionner, comme dans l'intégration.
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
    const key = `${d.line_id || d.line_ref}|${d.destination}`;
    const list = groups.get(key);
    if (list) list.push(d);
    else groups.set(key, [d]);
  }
  const rows: BoardRow[] = [];
  for (const deps of groups.values()) {
    const shown = shownOf(deps, perRow);
    const first = shown[0];
    if (first) rows.push({ first, departures: shown, platforms: platformsOf(shown) });
    if (rows.length >= max) break;
  }
  return rows;
}

/** Préfixe de réseau que la signalétique n'écrit pas dans le cartouche. */
export const NETWORK_PREFIX = /^(?:RER|Transilien|TER|Train)\s+/i;

/** Indice de ligne comparable : minuscules, sans préfixe de réseau (« RER », « Transilien »). */
const normLine = (v: string): string => v.trim().replace(NETWORK_PREFIX, '').toLowerCase();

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

/**
 * Au-delà, un relevé est trop ancien pour passer pour du temps réel, même
 * sans erreur publiée : l'intervalle d'interrogation va jusqu'à 15 min.
 */
export const STALE_AFTER_MS = 20 * 60_000;

/**
 * Les quais en échec, lus dans `errors`. L'intégration y écrit
 * `<quai>: <erreur>` pour un quai et `<ligne>: <erreur>` pour les messages
 * d'une ligne ; un identifiant de quai (`STIF:StopPoint:Q:…:`) contient des
 * deux-points, un identifiant de ligne (`C01384`) jamais.
 */
export function failedQuays(errors: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const e of errors) {
    const at = e.indexOf(': ');
    const ref = at > 0 ? e.slice(0, at) : '';
    if (ref.includes(':')) out.add(ref);
  }
  return out;
}

/**
 * Vrai si les horaires d'un arrêt ne sont plus actualisés : un quai au
 * moins a échoué (l'intégration garde alors ses anciens passages), ou le
 * dernier relevé date de plus de `STALE_AFTER_MS`.
 */
export function isStale(data: StopData, now: number): boolean {
  return failedQuays(data.errors).size > 0 || tooOld(data, now);
}

function tooOld(data: StopData, now: number): boolean {
  const at = data.lastUpdate ? new Date(data.lastUpdate).getTime() : Number.NaN;
  return Number.isFinite(at) && now - at > STALE_AFTER_MS;
}

/**
 * Vrai si l'interrogation est suspendue *et* que cela se voit. `polling` dit
 * seulement que l'intégration n'a plus de minuterie (`pref_disable_polling`) :
 * une automatisation qui appelle `homeassistant.update_entity` garde alors
 * l'arrêt à jour, et un bandeau « interrogation suspendue » sur des horaires
 * d'il y a une minute serait faux. Il ne paraît que si le dernier relevé est
 * trop ancien, ou inconnu.
 */
export function pollingSuspended(data: StopData, now: number): boolean {
  // Synchronisation désactivée : la pause est voulue, le bandeau neutre du
  // socle (`syncNotice`) le dit à la place.
  if (data.polling || syncOff(data)) return false;
  const at = data.lastUpdate ? new Date(data.lastUpdate).getTime() : Number.NaN;
  return !Number.isFinite(at) || now - at > STALE_AFTER_MS;
}

/**
 * Vrai si l'intégration publie la synchronisation de l'arrêt désactivée
 * (`sync_mode: off`, intégration v0.5.0). Faux sans `sync_mode` (intégration
 * plus ancienne) et pour `on` ou `timed`.
 */
export const syncOff = (data: StopData): boolean => data.collect?.sync?.mode === 'off';

/**
 * Vrai si l'état du trafic de l'arrêt ne peut pas être tenu pour vérifié :
 * synchronisation désactivée, et aucun relevé récent (`last_update` nul,
 * illisible ou plus ancien que `STALE_AFTER_MS`). Un « Trafic normal »
 * y serait une affirmation que rien ne vérifie : il devient « État inconnu »
 * (`stopStatus`, `lineStatus`). Un état grave publié ou déduit reste affiché.
 */
export function trafficUnverified(data: StopData, now: number): boolean {
  if (!syncOff(data)) return false;
  const at = data.lastUpdate ? new Date(data.lastUpdate).getTime() : Number.NaN;
  return !Number.isFinite(at) || now - at > STALE_AFTER_MS;
}

/**
 * Vrai si un bandeau dit déjà que l'arrêt n'est plus relevé (interrogation
 * suspendue ou synchronisation désactivée) : « Aucun départ prévu » serait
 * alors une affirmation que rien ne vérifie.
 */
export const paused = (data: StopData, now: number): boolean =>
  syncOff(data) || pollingSuspended(data, now);

/**
 * Vrai si le bandeau « mise à jour en échec » s'affiche. Synchronisation
 * désactivée : un relevé ancien est attendu, seul un quai en échec compte.
 */
export const showsStale = (data: StopData, now: number): boolean =>
  syncOff(data) ? failedQuays(data.errors).size > 0 : isStale(data, now);

/** Le prédicat « cet horaire n'est plus actualisé » d'un arrêt : son quai a échoué, ou tout l'arrêt est trop ancien. */
export function staleDeparture(data: StopData, now: number): (d: Departure) => boolean {
  const quays = failedQuays(data.errors);
  const old = tooOld(data, now);
  return (d) => old || quays.has(d.stop_ref);
}
