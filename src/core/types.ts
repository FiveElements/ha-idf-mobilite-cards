import type { HomeAssistant } from './ha-types';

/** Les trois habillages proposés par les cartes. */
export type Theme = 'dark' | 'light' | 'ha';
export const THEMES: readonly Theme[] = ['dark', 'light', 'ha'];

/**
 * Une ligne de transport, telle que publiée dans l'attribut `lines` — et
 * répétée dans chaque départ. Le mode est une chaîne libre côté intégration :
 * une valeur inconnue s'affiche comme un bus, jamais comme une erreur.
 */
export interface LineInfo {
  line_id: string;
  line_name: string;
  line_label: string;
  mode: string;
  network: string;
  operator: string;
  color: string;
  text_color: string;
}

/** Un passage, tel que publié dans l'attribut `departures`. */
export interface Departure extends LineInfo {
  line_ref: string;
  destination: string;
  direction: string;
  /** Horaire estimé (ISO) ; `null` si l'intégration n'en a publié aucun. */
  expected: string | null;
  /** Horaire théorique (ISO). */
  aimed: string | null;
  /** Retard en minutes, positif si en retard. */
  delay: number | null;
  status: string;
  /** Faux : horaire théorique, sans suivi temps réel. */
  realtime: boolean;
  platform: string | null;
  at_stop: boolean;
  mission: string | null;
  train_number: string | null;
  stop_ref: string;
}

/** Un message trafic, tel que publié dans l'attribut `messages`. */
export interface TrafficMessage {
  id: string;
  channel: string;
  severity: string;
  title: string;
  /** Texte brut ; les retours à la ligne sont rendus par `white-space: pre-line`. */
  text: string;
  lines: string[];
  line_names: string[];
  valid_until: string | null;
  /** Effet Navitia (`NO_SERVICE`…), ou `null`. */
  effect: string | null;
  source: string;
}

/** Les attributs d'un capteur « Prochain départ », relus et assainis. */
export interface StopData {
  stopName: string;
  commune: string;
  departures: Departure[];
  messages: TrafficMessage[];
  lines: LineInfo[];
  lastUpdate: string | null;
  errors: string[];
}

/**
 * Un arrêt tel qu'une carte le voit, une fois résolu.
 *
 * - `missing` : aucune entité — l'appareil n'a pas de capteur « Prochain
 *   départ », ou l'identifiant explicite n'existe pas ;
 * - `unavailable` : l'entité existe mais n'a pas d'état exploitable ;
 * - `ok` : `data` est rempli (éventuellement de listes vides).
 */
export interface StopView {
  /** Ce que l'utilisateur a configuré : un identifiant d'appareil ou d'entité. */
  ref: string;
  entityId: string | undefined;
  status: 'missing' | 'unavailable' | 'ok';
  name: string;
  data: StopData | undefined;
}

/** La configuration commune aux trois cartes. */
export interface IdfCardConfig {
  type: string;
  /** Un appareil d'arrêt, ou plusieurs (tableau et trafic). */
  device_id?: string | string[];
  /** Surcharge explicite : un capteur « Prochain départ ». */
  entity?: string;
  /** Surcharge explicite : plusieurs capteurs « Prochain départ ». */
  entities?: string[];
  title?: string;
  theme?: Theme;
  [option: string]: unknown;
}

/** Ce que le socle passe à la carte au moment du rendu. */
export interface RenderCtx<C extends IdfCardConfig = IdfCardConfig> {
  hass: HomeAssistant;
  config: C;
  /** Horodatage du rendu : toutes les durées d'un même rendu partent de lui. */
  now: number;
  timeZone: string;
  stops: StopView[];
  isOpen(key: string): boolean;
  toggle(key: string): void;
}
