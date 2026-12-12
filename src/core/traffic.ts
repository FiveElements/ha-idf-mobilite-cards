import { t } from '../localize';
import type { Departure, LineInfo, StopData, TrafficKey, TrafficMessage } from './types';
import { NETWORK_PREFIX, failedQuays, trafficUnverified } from './departures';
import { isExpired, isGone, isRunning } from './time';

export type { TrafficKey };

export interface TrafficStatus {
  key: TrafficKey;
  icon: string;
  label: string;
}

const ICONS: Record<TrafficKey, string> = {
  ok: 'mdi:check-circle',
  info: 'mdi:information',
  warn: 'mdi:alert',
  stop: 'mdi:close-octagon',
  unknown: 'mdi:help-circle',
};

const RANK: Record<TrafficKey, number> = { ok: 0, unknown: 1, info: 2, warn: 3, stop: 4 };

const status = (key: TrafficKey, label = t(`traffic.${key}`)): TrafficStatus => ({
  key,
  icon: ICONS[key],
  label,
});

/** L'icône d'un état, pour un résumé qui n'est pas celui d'une ligne. */
export const trafficIcon = (key: TrafficKey): string => ICONS[key];

/** Le plus grave de deux états. */
export const worst = (a: TrafficKey, b: TrafficKey): TrafficKey => (RANK[b] > RANK[a] ? b : a);

/**
 * L'état porté par un seul message.
 *
 * Interrompu : catégorie `interrupted` (contrat v1), ou effet `NO_SERVICE`
 * sur une **perturbation**. L'intégration rétrograde en `information` les
 * pannes d'ascenseur ou d'escalier en gardant `NO_SERVICE` : sans la
 * condition de sévérité, un ascenseur en panne afficherait « Trafic
 * interrompu ». Perturbé : sévérité `perturbation`. Sinon information.
 */
function messageKey(m: TrafficMessage): TrafficKey {
  if (m.category === 'interrupted') return 'stop';
  if (m.category === 'equipment' || m.category === 'information') return 'info';
  if (m.severity !== 'perturbation') return 'info';
  return m.effect === 'NO_SERVICE' && m.category === null ? 'stop' : 'warn';
}

/** Les messages encore valides à `now` : un message expiré (`isExpired`) est écarté. */
export const currentMessages = (
  messages: readonly TrafficMessage[],
  now: number
): TrafficMessage[] => messages.filter((m) => !isExpired(m, now));

/**
 * L'état d'une ligne d'après ses messages, du plus grave au plus léger :
 * interrompu, perturbé, information, normal (aucun message). Avec `now`,
 * les messages expirés ne comptent pas.
 */
export function trafficStatus(messages: readonly TrafficMessage[], now?: number): TrafficStatus {
  const current = now === undefined ? messages : currentMessages(messages, now);
  return status(current.map(messageKey).reduce<TrafficKey>(worst, 'ok'));
}

/**
 * L'état publié par l'intégration, s'il tient. Elle publie « stop » pour tout
 * effet `NO_SERVICE`, panne d'ascenseur rétrogradée en information comprise :
 * un « stop » qu'aucun message n'interrompt au sens de `messageKey` est
 * écarté, et l'état est alors déduit des messages. Les autres valeurs
 * publiées priment telles quelles.
 */
function published(key: TrafficKey | undefined, messages: readonly TrafficMessage[]): TrafficKey {
  if (key !== undefined && (key !== 'stop' || messages.some((m) => messageKey(m) === 'stop'))) {
    return key;
  }
  return trafficStatus(messages).key;
}

/** Vrai si une entrée d'`errors` est celle d'une ligne : sa référence n'a pas de deux-points. */
const isLineError = (e: string): boolean => {
  const at = e.indexOf(': ');
  return at > 0 && !e.slice(0, at).includes(':');
};

/**
 * L'état d'un arrêt : celui publié par l'intégration s'il tient, sinon celui
 * déduit des messages encore valides (`now`, sinon l'heure courante).
 *
 * - « Trafic normal » alors que les messages d'une ligne n'ont pas pu être
 *   récupérés, ou que l'arrêt n'a pas de relevé récent et sa synchronisation
 *   est désactivée (`trafficUnverified`) : « État inconnu », que la zone
 *   d'annonce ne lise jamais « Trafic normal » à tort.
 * - Avec `now` : interrompu, mais chaque ligne visée par une interruption a
 *   encore un passage temps réel qui roule (`lineStatus`) : « Interruption
 *   partielle », comme la tuile et la carte trafic.
 */
export function stopStatus(data: StopData, now?: number): TrafficStatus {
  const at = now ?? Date.now();
  const messages = currentMessages(data.messages, at);
  const key = published(data.trafficStatus, messages);
  if (key === 'ok' && (data.errors.some(isLineError) || trafficUnverified(data, at))) {
    return status('unknown');
  }
  if (key === 'stop' && now !== undefined) {
    const known = new Map<string, LineInfo>();
    for (const l of [...data.lines, ...data.departures]) {
      if (l.line_id && !known.has(l.line_id)) known.set(l.line_id, l);
    }
    const cuts = messages.filter((m) => messageKey(m) === 'stop');
    const partial =
      cuts.length > 0 &&
      cuts.every(
        (m) =>
          m.lines.length > 0 &&
          m.lines.every((id) => {
            const line = known.get(id);
            return (
              line !== undefined &&
              lineStatus(line, messages, data.departures, data.errors, now).key !== 'stop'
            );
          })
      );
    if (partial) return status('warn', t('traffic.partial'));
  }
  return status(key);
}

/** Les messages qui concernent une ligne. */
export const messagesForLine = (
  messages: readonly TrafficMessage[],
  lineId: string
): TrafficMessage[] => messages.filter((m) => m.lines.includes(lineId));

/** Vrai si la récupération des messages de cette ligne a échoué (`errors`). */
export const lineFailed = (errors: readonly string[], lineId: string): boolean =>
  lineId !== '' && errors.some((e) => e.startsWith(`${lineId}: `));

/**
 * L'état d'une ligne tel que les cartes l'affichent.
 *
 * - L'état publié par l'intégration (`traffic_status`, contrat v1) prime,
 *   sauf un « stop » qu'aucun message de la ligne n'interrompt ; sans lui,
 *   il est déduit des messages.
 * - Les messages expirés à `now` ne comptent pas.
 * - Aucun message et une récupération en échec : « État inconnu », jamais
 *   « Trafic normal ». De même pour un normal que rien ne vérifie
 *   (`unverified` : aucun arrêt de la ligne n'a de relevé fiable, voir
 *   `trafficUnverified`).
 * - Interrompu alors qu'un passage suivi en temps réel de cette ligne roule
 *   encore à l'arrêt : « Interruption partielle ». Navitia vise souvent un
 *   tronçon ; afficher « interrompu » à côté d'un bus à 2 min ferait douter de
 *   tout l'affichage. Un passage dépassé à `now` (`isGone`) ou d'un quai en
 *   échec, dont l'horaire n'est plus actualisé, ne compte pas.
 */
export function lineStatus(
  line: LineInfo,
  messages: readonly TrafficMessage[],
  departures: readonly Departure[] = [],
  errors: readonly string[] = [],
  now: number = Date.now(),
  unverified = false
): TrafficStatus {
  const own = messagesForLine(currentMessages(messages, now), line.line_id);
  let key = published(line.traffic_status, own);
  if (key === 'ok' && own.length === 0 && lineFailed(errors, line.line_id)) key = 'unknown';
  if (key === 'ok' && unverified) key = 'unknown';
  const failed = failedQuays(errors);
  if (
    key === 'stop' &&
    departures.some(
      (d) =>
        d.line_id === line.line_id &&
        d.realtime &&
        d.expected !== null &&
        isRunning(d) &&
        !isGone(d, now) &&
        !failed.has(d.stop_ref)
    )
  ) {
    return status('warn', t('traffic.partial'));
  }
  return status(key);
}

const MODE_ORDER: Record<string, number> = { metro: 0, rail: 1, tram: 2, bus: 3 };

/** Ordre d'affichage : métro, train/RER, tram, bus, puis l'indice en ordre naturel. */
export function compareLines(a: LineInfo, b: LineInfo): number {
  return (
    (MODE_ORDER[a.mode] ?? 9) - (MODE_ORDER[b.mode] ?? 9) ||
    a.line_label
      .replace(NETWORK_PREFIX, '')
      .localeCompare(b.line_label.replace(NETWORK_PREFIX, ''), 'fr', { numeric: true })
  );
}

/** Sévérités connues ; toute autre valeur est traitée comme une information. */
export function severityClass(severity: string): 'perturbation' | 'information' | 'commercial' {
  return severity === 'perturbation' || severity === 'commercial' ? severity : 'information';
}
