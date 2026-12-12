import { t } from '../localize';
import type { Departure, LineInfo, StopData, TrafficKey, TrafficMessage } from './types';
import { NETWORK_PREFIX } from './departures';
import { isRunning } from './time';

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

/**
 * L'état d'une ligne d'après ses messages, du plus grave au plus léger :
 * interrompu, perturbé, information, normal (aucun message).
 */
export function trafficStatus(messages: readonly TrafficMessage[]): TrafficStatus {
  return status(messages.map(messageKey).reduce<TrafficKey>(worst, 'ok'));
}

/** L'état publié par l'intégration s'il existe, sinon celui déduit des messages. */
export const stopStatus = (data: StopData): TrafficStatus =>
  status(data.trafficStatus ?? trafficStatus(data.messages).key);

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
 * - L'état publié par l'intégration (`traffic_status`, contrat v1) prime ;
 *   sans lui, il est déduit des messages.
 * - Aucun message et une récupération en échec : « État inconnu », jamais
 *   « Trafic normal ».
 * - Interrompu alors qu'un passage suivi en temps réel de cette ligne roule
 *   encore à l'arrêt : « Interruption partielle ». Navitia vise souvent un
 *   tronçon ; afficher « interrompu » à côté d'un bus à 2 min ferait douter de
 *   tout l'affichage.
 */
export function lineStatus(
  line: LineInfo,
  messages: readonly TrafficMessage[],
  departures: readonly Departure[] = [],
  errors: readonly string[] = []
): TrafficStatus {
  const own = messagesForLine(messages, line.line_id);
  let key = line.traffic_status ?? trafficStatus(own).key;
  if (key === 'ok' && own.length === 0 && lineFailed(errors, line.line_id)) key = 'unknown';
  if (
    key === 'stop' &&
    departures.some(
      (d) => d.line_id === line.line_id && d.realtime && d.expected !== null && isRunning(d)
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
