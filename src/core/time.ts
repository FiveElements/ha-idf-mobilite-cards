import { t } from '../localize';
import type { Departure, TrafficMessage } from './types';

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

/** « 13/12/2026 », ou « 13/12 » sans l'année, dans le fuseau donné. */
const dayOf = (date: Date, timeZone: string, year: boolean): string =>
  new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    ...(year ? { year: 'numeric' } : {}),
    timeZone,
  }).format(date);

/**
 * Le jour (« 11/12 ») d'une date qui n'est pas celle de `now` dans le fuseau
 * donné, à écrire devant son heure ; vide le même jour, ou pour une date
 * illisible. Sans lui, « données de 18:00 » ferait passer un relevé de la
 * veille pour un relevé du jour.
 */
export function otherDay(value: string | number | Date, now: number, timeZone: string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return dayOf(date, timeZone, true) === dayOf(new Date(now), timeZone, true)
    ? ''
    : dayOf(date, timeZone, false);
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

/**
 * Vrai si le passage peut encore se prendre : ni supprimé, ni parti, ni
 * manqué, ni non desservi. La décision de l'intégration (`running`, contrat
 * v1) prime : elle connaît aussi les passages sans montée. Sans elle, la
 * règle des statuts sert de repli.
 */
export const isRunning = (dep: Departure): boolean =>
  dep.running ?? !STATUS_WITH_LABEL.has(dep.status);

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

/**
 * Le message est expiré : sa fin de validité (`valid_until`) est passée.
 * L'intégration ne le retire qu'à son rafraîchissement ; entre deux, comme
 * pour un passage parti (`isGone`), les cartes l'écartent du calcul de
 * l'état et de l'affichage. Sans fin lisible, un message n'expire jamais.
 */
export function isExpired(message: Pick<TrafficMessage, 'valid_until'>, now: number): boolean {
  if (!message.valid_until) return false;
  const at = new Date(message.valid_until).getTime();
  return Number.isFinite(at) && at < now;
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
  // L'intégration dit qu'il ne se prend pas (sans montée, par exemple) sans
  // que le statut le nomme : le passage ne peut pas s'afficher comme un départ.
  if (dep.running === false) {
    return { kind: 'status', text: t('status.notExpected'), theoretical: false, blink: false };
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

/**
 * Le retard à afficher en pastille, ou `undefined` s'il n'y en a pas à
 * montrer : jamais à côté d'un passage qu'on ne peut plus prendre (« Non
 * desservi +4 » n'a pas de sens), ni d'un véhicule à quai.
 */
export function delayOf(
  dep: Departure,
  timeZone: string
): { minutes: number; planned: string } | undefined {
  if (
    dep.delay === null ||
    dep.delay <= 0 ||
    !isRunning(dep) ||
    dep.at_stop ||
    dep.status === 'arrived' ||
    !dep.aimed
  ) {
    return undefined;
  }
  const planned = formatClock(dep.aimed, timeZone);
  return planned ? { minutes: dep.delay, planned } : undefined;
}

export interface LeaveLabel {
  /** `in` : partir dans N min ; `now` : partir maintenant ; `late` : trop juste à pied. */
  kind: 'in' | 'now' | 'late';
  minutes: number;
}

/**
 * Quand partir à pied pour ce passage (contrat v1, `leave_at`), ou
 * `undefined` si l'intégration ne le publie pas, si l'heure est illisible ou
 * si le passage ne roule pas. Calculé avec l'heure du rendu : la carte
 * décompte seule entre deux mises à jour de l'intégration.
 *
 * Les minutes sont arrondies vers le HAUT, comme l'intégration (`walk.py`) :
 * « Partez maintenant » seulement une fois `leave_at` atteint, et 30 s avant
 * on lit « Partir dans 1 min ». Trop juste au-delà d'une minute de retard.
 */
export function leaveLabel(dep: Departure, now: number): LeaveLabel | undefined {
  if (!isRunning(dep) || !dep.leave_at) return undefined;
  const at = new Date(dep.leave_at).getTime();
  if (Number.isNaN(at)) return undefined;
  const ms = at - now;
  if (ms < -60_000) return { kind: 'late', minutes: Math.floor(ms / 60_000) };
  if (ms <= 0) return { kind: 'now', minutes: 0 };
  return { kind: 'in', minutes: Math.ceil(ms / 60_000) };
}
