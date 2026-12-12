import { t } from '../localize';
import type { Departure } from './types';

/**
 * Le fuseau à passer à `Intl`, déduit de la préférence de l'utilisateur.
 *
 * `hass.locale.time_zone` vaut `'local'` ou `'server'`, jamais un
 * identifiant IANA : le passer tel quel à `Intl.DateTimeFormat` lève une
 * `RangeError`. Le fuseau obtenu est vérifié avant d'être rendu.
 */
export function resolveTimeZone(hass: {
  locale?: { time_zone?: string };
  config?: { time_zone?: string };
}): string {
  const browser = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const preference = hass.locale?.time_zone;
  const candidate =
    preference === 'server'
      ? hass.config?.time_zone
      : preference === 'local' || !preference
        ? browser
        : preference;
  return usable(candidate) ? candidate : usable(browser) ? browser : 'UTC';
}

function usable(timeZone: string | undefined): timeZone is string {
  if (!timeZone) return false;
  try {
    return new Intl.DateTimeFormat('fr-FR', { timeZone }).resolvedOptions().timeZone !== '';
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** « 08:05 » dans le fuseau donné ; chaîne vide pour une date illisible. */
export function formatClock(value: string | number | Date, timeZone: string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  let fmt = formatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone });
    formatters.set(timeZone, fmt);
  }
  return fmt.format(date);
}

/** Minutes entières (arrondies vers le bas) avant l'horaire ; `undefined` si illisible. */
export function minutesUntil(iso: string | null, now: number): number | undefined {
  if (!iso) return undefined;
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return undefined;
  return Math.floor((at - now) / 60000);
}

/**
 * Les statuts qui remplacent l'horaire par un libellé. Ce sont aussi les
 * passages qu'on ne peut plus prendre : la tuile les saute (`isRunning`).
 */
const STATUS_WITH_LABEL = new Set(['cancelled', 'departed', 'missed', 'notExpected']);

/** Vrai si le passage peut encore se prendre : ni supprimé, ni parti, ni manqué, ni non desservi. */
export const isRunning = (dep: Departure): boolean => !STATUS_WITH_LABEL.has(dep.status);

/**
 * Le passage est parti : son horaire est dépassé de plus d'une minute.
 *
 * L'intégration ne retire les passages partis qu'à son rafraîchissement, et
 * garde ceux d'un arrêt dont tous les quais ont échoué. Entre deux mises à
 * jour, la carte doit donc les écarter elle-même, sans quoi un passage parti
 * depuis dix minutes resterait « À l'approche ». Un passage sans horaire
 * lisible n'est jamais écarté.
 */
export function isGone(dep: Departure, now: number): boolean {
  const m = minutesUntil(dep.expected ?? dep.aimed, now);
  return m !== undefined && m < -1;
}

export type TimeKind = 'status' | 'now' | 'clock' | 'minutes' | 'unknown';

export interface TimeLabel {
  kind: TimeKind;
  text: string;
  /** Unité affichée en petit après le nombre (`min`). */
  unit?: string;
  /** Horaire sans suivi temps réel : affiché en italique atténué. */
  theoretical: boolean;
  /** « À quai » et « À l'approche » clignotent (sauf mouvement réduit). */
  blink: boolean;
}

/**
 * Ce que la colonne « temps » affiche pour un passage :
 *
 * - un statut (supprimé, parti…) prime sur tout horaire ;
 * - « À quai » si le véhicule est à l'arrêt, « À l'approche » de -1 à 0 minute
 *   (italique atténué s'il n'a pas de suivi temps réel), « Parti » au-delà ;
 * - l'heure à partir de 60 minutes, le nombre de minutes en dessous.
 */
export function timeLabel(dep: Departure, now: number, timeZone: string): TimeLabel {
  if (STATUS_WITH_LABEL.has(dep.status)) {
    return { kind: 'status', text: t(`status.${dep.status}`), theoretical: false, blink: false };
  }
  if (dep.at_stop || dep.status === 'arrived') {
    return { kind: 'now', text: t('time.at_stop'), theoretical: false, blink: true };
  }
  const iso = dep.expected ?? dep.aimed;
  const m = minutesUntil(iso, now);
  if (m === undefined || iso === null) {
    return { kind: 'unknown', text: t('time.unknown'), theoretical: false, blink: false };
  }
  const theoretical = !dep.realtime;
  // Les cartes écartent ces passages (isGone) ; ce repli ne s'affiche que si
  // un appelant oublie de le faire, et ne ment pas.
  if (m < -1)
    return { kind: 'status', text: t('status.departed'), theoretical: false, blink: false };
  // Un passage théorique garde son italique jusqu'au bout : c'est au moment
  // du départ que l'usager doit savoir qu'aucun véhicule n'est suivi.
  if (m <= 0) return { kind: 'now', text: t('time.approaching'), theoretical, blink: true };
  if (m >= 60)
    return { kind: 'clock', text: formatClock(iso, timeZone), theoretical, blink: false };
  return {
    kind: 'minutes',
    text: String(m),
    unit: t('common.minutes_unit'),
    theoretical,
    blink: false,
  };
}

/** Le retard à afficher en pastille, ou `undefined` s'il n'y en a pas à montrer. */
export function delayOf(
  dep: Departure,
  timeZone: string
): { minutes: number; planned: string } | undefined {
  if (dep.delay === null || dep.delay <= 0 || dep.status === 'cancelled' || !dep.aimed) {
    return undefined;
  }
  const planned = formatClock(dep.aimed, timeZone);
  return planned ? { minutes: dep.delay, planned } : undefined;
}
