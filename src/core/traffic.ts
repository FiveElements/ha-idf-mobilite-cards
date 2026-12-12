import { t } from '../localize';
import type { LineInfo, TrafficMessage } from './types';

export type TrafficKey = 'ok' | 'info' | 'warn' | 'stop';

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
};

/** Les effets Navitia qui signifient qu'aucun train ne circule. */
const NO_SERVICE_EFFECTS = new Set(['NO_SERVICE']);

/**
 * L'état d'une ligne d'après ses messages, du plus grave au plus léger :
 * interrompu (effet `NO_SERVICE`), perturbé (sévérité `perturbation`),
 * information (tout autre message), normal (aucun message).
 */
export function trafficStatus(messages: readonly TrafficMessage[]): TrafficStatus {
  const key: TrafficKey =
    messages.length === 0
      ? 'ok'
      : messages.some((m) => m.effect !== null && NO_SERVICE_EFFECTS.has(m.effect))
        ? 'stop'
        : messages.some((m) => m.severity === 'perturbation')
          ? 'warn'
          : 'info';
  return { key, icon: ICONS[key], label: t(`traffic.${key}`) };
}

/** Les messages qui concernent une ligne. */
export const messagesForLine = (
  messages: readonly TrafficMessage[],
  lineId: string
): TrafficMessage[] => messages.filter((m) => m.lines.includes(lineId));

const MODE_ORDER: Record<string, number> = { metro: 0, rail: 1, tram: 2, bus: 3 };

/** Ordre d'affichage : métro, train/RER, tram, bus, puis l'indice en ordre naturel. */
export function compareLines(a: LineInfo, b: LineInfo): number {
  return (
    (MODE_ORDER[a.mode] ?? 9) - (MODE_ORDER[b.mode] ?? 9) ||
    a.line_label.localeCompare(b.line_label, 'fr', { numeric: true })
  );
}

/** Sévérités connues ; toute autre valeur est traitée comme une information. */
export function severityClass(severity: string): 'perturbation' | 'information' | 'commercial' {
  return severity === 'perturbation' || severity === 'commercial' ? severity : 'information';
}
