import type { HassEntity } from './ha-types';
import type { Departure, LineInfo, StopData, TrafficKey, TrafficMessage, WalkInfo } from './types';

/**
 * Relecture défensive des attributs publiés par l'intégration.
 *
 * Un attribut d'entité n'est typé nulle part : une version plus ancienne de
 * l'intégration, une entité restaurée ou un attribut retiré ne doivent
 * jamais faire lever le rendu. Chaque champ est donc relu avec un repli, et
 * un élément de liste qui n'est pas un objet est écarté.
 */
type Raw = Record<string, unknown>;

export const isRecord = (v: unknown): v is Raw =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const str = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : fallback;

const strOrNull = (v: unknown): string | null => {
  const s = str(v);
  return s === '' ? null : s;
};

const intOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null;

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

const records = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRecord) : []);

const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

/**
 * L'état du trafic publié (contrat v1). Les clés des cartes sont acceptées
 * telles quelles ; celles du capteur « État du trafic » de l'intégration
 * (`normal`, `disrupted`…) sont ramenées aux nôtres. Toute autre valeur est
 * ignorée : la carte retombe alors sur sa propre déduction.
 */
const TRAFFIC_KEYS: Record<string, TrafficKey> = {
  ok: 'ok',
  info: 'info',
  warn: 'warn',
  stop: 'stop',
  normal: 'ok',
  information: 'info',
  equipment: 'info',
  disrupted: 'warn',
  interrupted: 'stop',
};

const trafficKey = (v: unknown): TrafficKey | undefined =>
  typeof v === 'string' && Object.hasOwn(TRAFFIC_KEYS, v) ? TRAFFIC_KEYS[v] : undefined;

function parseWalk(v: unknown): WalkInfo | null {
  if (!isRecord(v)) return null;
  const minutes = numOrNull(v.minutes);
  const distance = numOrNull(v.distance_m);
  if (minutes === null && distance === null) return null;
  // `margin` et `warn_before` : une clé absente ou illisible reste absente,
  // comme les autres clés v1 (un objet d'une intégration plus ancienne garde sa forme).
  const margin = numOrNull(v.margin);
  const warn = numOrNull(v.warn_before);
  return {
    minutes: minutes === null ? null : Math.round(minutes),
    distance_m: distance,
    ...(margin === null ? {} : { margin }),
    ...(warn === null ? {} : { warn_before: warn }),
  };
}

export function parseLine(r: Raw): LineInfo {
  return {
    line_id: str(r.line_id),
    line_name: str(r.line_name),
    line_label: str(r.line_label),
    mode: str(r.mode, 'bus'),
    network: str(r.network),
    operator: str(r.operator),
    color: str(r.color),
    text_color: str(r.text_color),
    ...withTraffic(trafficKey(r.traffic_status)),
  };
}

// Une clé absente plutôt que `undefined` : une ligne d'une intégration
// ancienne garde exactement sa forme d'origine.
const withTraffic = (key: TrafficKey | undefined): { traffic_status?: TrafficKey } =>
  key ? { traffic_status: key } : {};

export function parseDeparture(r: Raw): Departure {
  return {
    ...parseLine(r),
    line_ref: str(r.line_ref),
    destination: str(r.destination),
    direction: str(r.direction),
    expected: strOrNull(r.expected),
    aimed: strOrNull(r.aimed),
    delay: intOrNull(r.delay),
    status: str(r.status),
    realtime: r.realtime === true,
    platform: strOrNull(r.platform),
    at_stop: r.at_stop === true,
    mission: strOrNull(r.mission),
    train_number: strOrNull(r.train_number),
    stop_ref: str(r.stop_ref),
    ...(typeof r.running === 'boolean' ? { running: r.running } : {}),
    leave_at: strOrNull(r.leave_at),
  };
}

export function parseMessage(r: Raw): TrafficMessage {
  return {
    id: str(r.id),
    channel: str(r.channel),
    severity: str(r.severity, 'information'),
    title: str(r.title),
    text: str(r.text),
    lines: strings(r.lines),
    line_names: strings(r.line_names),
    valid_until: strOrNull(r.valid_until),
    effect: strOrNull(r.effect),
    source: str(r.source),
    category: strOrNull(r.category),
    scope: strOrNull(r.scope),
  };
}

/** Relit tous les attributs d'un capteur « Prochain départ ». */
export function parseStop(entity: HassEntity): StopData {
  const a = isRecord(entity.attributes) ? entity.attributes : {};
  const traffic = trafficKey(a.traffic_status);
  return {
    stopName: str(a.stop_name),
    commune: str(a.commune),
    departures: records(a.departures).map(parseDeparture),
    messages: records(a.messages).map(parseMessage),
    lines: records(a.lines).map(parseLine),
    lastUpdate: strOrNull(a.last_update),
    errors: strings(a.errors),
    contractVersion: intOrNull(a.contract_version),
    ...(traffic ? { trafficStatus: traffic } : {}),
    polling: a.polling !== false,
    walk: parseWalk(a.walk),
  };
}
