import type { HomeAssistant } from './ha-types';

/**
 * L'état du trafic d'une ligne ou d'un arrêt, du plus léger au plus grave.
 * `unknown` : la récupération des messages de la ligne a échoué et aucun
 * message n'est en cache, l'intégration publie `traffic_status: null`, ou
 * l'arrêt n'a pas de relevé récent ; la carte ne conclut pas « Trafic normal ».
 */
export type TrafficKey = 'ok' | 'info' | 'warn' | 'stop' | 'unknown';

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
  /**
   * État du trafic publié par l'intégration (contrat v1) ; absent avant.
   * `unknown` quand l'intégration publie `null` (v0.5.4).
   */
  traffic_status?: TrafficKey;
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
  /**
   * Contrat v1 : vrai si le passage peut encore se prendre, décidé par
   * l'intégration. Absent d'une intégration plus ancienne : la carte retombe
   * alors sur sa propre règle (`isRunning`).
   */
  running?: boolean;
  /** Contrat v1 : heure de départ à pied conseillée (ISO), ou `null`. */
  leave_at: string | null;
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
  /**
   * Contrat v1 : catégorie (`interrupted`, `partially_interrupted`,
   * `stop_closed`, `disrupted`, `information`, `equipment`), ou `null`.
   */
  category: string | null;
  /** Contrat v1 : portée (`line`, `network`, `stop`), ou `null`. */
  scope: string | null;
}

/** Contrat v1 : la marche jusqu'à l'arrêt, si l'utilisateur l'a configurée. */
export interface WalkInfo {
  minutes: number | null;
  distance_m: number | null;
  /** Marge ajoutée à la marche, en minutes ; absente si non publiée. */
  margin?: number;
  /** Seuil d'avertissement « il est temps de partir », en minutes ; absent si non publié. */
  warn_before?: number;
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
  /** Contrat v1 : version du contrat d'attributs ; `null` avant la v1. */
  contractVersion: number | null;
  /** Contrat v1 : état du trafic de l'arrêt ; absent avant, `unknown` s'il est publié nul. */
  trafficStatus?: TrafficKey;
  /**
   * Interrogation périodique de Home Assistant (`system_polling`, intégration
   * v0.5.4, l'inverse de `pref_disable_polling`) ; absente avant.
   */
  systemPolling?: boolean;
  /** Contrat v1 : faux si l'interrogation de l'arrêt est suspendue. Vrai par défaut. */
  polling: boolean;
  /** Contrat v1 : la marche jusqu'à l'arrêt, ou `null`. */
  walk: WalkInfo | null;
  /**
   * Collecte intelligente (intégration v0.4.0) : absente d'une intégration
   * plus ancienne, qui ne publie pas `interest`.
   */
  collect?: CollectInfo;
}

/** Le niveau de collecte d'un arrêt (intégration v0.4.0). */
export type Interest = 'hot' | 'warm' | 'cold' | 'suspended' | 'manual';
export const INTERESTS: readonly Interest[] = ['hot', 'warm', 'cold', 'suspended', 'manual'];

/** La fraîcheur du tableau d'un arrêt (intégration v0.4.0). */
export type Freshness = 'fresh' | 'recent' | 'stale' | 'restored' | 'none';
export const FRESHNESS: readonly Freshness[] = ['fresh', 'recent', 'stale', 'restored', 'none'];

/** Le mode de synchronisation d'un arrêt (intégration v0.5.0) : une liste fermée. */
export type SyncMode = 'off' | 'on' | 'timed';
export const SYNC_MODES: readonly SyncMode[] = ['off', 'on', 'timed'];

/** La synchronisation d'un arrêt, relue et assainie. */
export interface SyncInfo {
  mode: SyncMode;
  /** Fin d'une synchronisation limitée dans le temps (ISO), ou `null`. */
  until: string | null;
}

/** Ce que l'intégration dit de la collecte d'un arrêt, relu et assaini. */
export interface CollectInfo {
  /** Le niveau ; `null` s'il est vide ou inconnu de ces cartes. */
  interest: Interest | null;
  /** La raison du niveau : une liste ouverte, une valeur inconnue est admise. */
  reason: string | null;
  /** Secondes entre deux relevés ; `null` sans relevé périodique. */
  pollInterval: number | null;
  /** Absente si l'intégration publie une valeur que ces cartes ne connaissent pas. */
  freshness?: Freshness;
  /** Secondes depuis le plus ancien relevé affiché, au moment de la publication. */
  dataAge: number | null;
  /** Prochain relevé prévu (ISO), ou `null`. */
  nextPoll: string | null;
  /** Absente avant l'intégration v0.5.0, ou pour un mode que ces cartes ne connaissent pas. */
  sync?: SyncInfo;
}

/** Un capteur de quota de l'appareil « API PRIM », relu et assaini. */
export interface QuotaData {
  /** Requêtes restantes du jour (l'état du capteur) ; `null` si inconnu. */
  remaining: number | null;
  limitDay: number | null;
  plannedPerDay: number | null;
  /** Fin d'un blocage par PRIM (ISO), ou `null`. */
  blockedUntil: string | null;
}

/** Les compteurs de requêtes du jour de l'appareil « API PRIM ». */
export interface RequestCounts {
  today: number | null;
  savedPercent: number | null;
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
  /**
   * Inscrite au registre mais pas encore dans `hass.states` : l'intégration
   * démarre. Les premières secondes, la carte dit « Chargement… ».
   */
  pending: boolean;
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
  /**
   * Vrai pendant la première minute après le premier rendu : un capteur
   * inscrit mais pas encore chargé (`StopView.pending`) y est « en
   * chargement », pas « indisponible ».
   */
  loading: boolean;
  stops: StopView[];
  isOpen(key: string): boolean;
  toggle(key: string): void;
}
