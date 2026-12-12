import type { HassEntity } from './ha-types';
import type { Departure, LineInfo, StopData, TrafficMessage } from './types';

/**
 * Relecture défensive des attributs publiés par l'intégration.
 *
 * Un attribut d'entité n'est typé nulle part : une version plus ancienne de
 * l'intégration, une entité restaurée ou un attribut retiré ne doivent
 * jamais faire lever le rendu. Chaque champ est donc relu avec un repli, et
 * un élément de liste qui n'est pas un objet est écarté.
 */
type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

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
  };
}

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
  };
}

/** Relit tous les attributs d'un capteur « Prochain départ ». */
export function parseStop(entity: HassEntity): StopData {
  const a = isRecord(entity.attributes) ? entity.attributes : {};
  return {
    stopName: str(a.stop_name),
    commune: str(a.commune),
    departures: records(a.departures).map(parseDeparture),
    messages: records(a.messages).map(parseMessage),
    lines: records(a.lines).map(parseLine),
    lastUpdate: strOrNull(a.last_update),
    errors: strings(a.errors),
  };
}
