/**
 * Les attributs du capteur « Prochain départ » dans les deux formes que les
 * cartes doivent lire : celle de l'intégration v0.1 (sans contrat versionné)
 * et celle du contrat v1 (`contract_version: 1`), qui n'ajoute que des clés.
 *
 * Données synthétiques : « Gare Démo », quai 900001, lignes C09001 à C09003.
 */

const QUAY = 'STIF:StopPoint:Q:900001:';

/** 12 décembre 2026, 10:00 à Paris, comme `NOW` de data.ts. */
const at = (minutes: number): string =>
  new Date(Date.UTC(2026, 11, 12, 9, minutes, 30)).toISOString();

/** Une heure de départ conseillée à la minute pile, comme l'intégration la publie. */
const leaveAt = (minutes: number): string =>
  new Date(Date.UTC(2026, 11, 12, 9, minutes)).toISOString();

const T9 = {
  line_id: 'C09001',
  line_name: 'Tramway 9',
  line_label: 'T9',
  mode: 'tram',
  network: 'Tramway',
  operator: 'Démo',
  color: '#5B9BD5',
  text_color: '#000000',
};
const BUS = {
  line_id: 'C09002',
  line_name: 'Bus 999',
  line_label: '999',
  mode: 'bus',
  network: 'Bus',
  operator: 'Démo',
  color: '#82C8E6',
  text_color: '#000000',
};
const RER = {
  line_id: 'C09003',
  line_name: 'RER Z',
  line_label: 'RER Z',
  mode: 'rail',
  network: 'RER',
  operator: 'Démo',
  color: '#5291CE',
  text_color: '#FFFFFF',
};

const departure = (line: typeof T9, minutes: number, extra: Record<string, unknown> = {}) => ({
  ...line,
  line_ref: `STIF:Line::${line.line_id}:`,
  destination: 'Porte Démo',
  direction: '',
  expected: at(minutes),
  aimed: at(minutes),
  delay: 0,
  status: 'onTime',
  realtime: true,
  platform: null,
  at_stop: false,
  mission: null,
  train_number: null,
  stop_ref: QUAY,
  ...extra,
});

const message = {
  id: 'demo-1',
  channel: 'Perturbation',
  severity: 'perturbation',
  title: 'Trafic interrompu',
  text: 'Aucun train entre Gare Démo et Porte Démo.',
  lines: ['C09003'],
  line_names: ['RER Z'],
  valid_until: null,
  effect: 'NO_SERVICE',
  source: 'navitia',
};

/** Forme v0.1 : aucune clé du contrat v1. */
export const V01 = {
  idf_mobilite: true,
  stop_name: 'Gare Démo',
  commune: 'Ville Démo',
  monitoring_refs: [QUAY],
  departures: [
    departure(T9, 2),
    departure(BUS, 4, { status: 'cancelled' }),
    departure(RER, 9, {
      delay: 4,
      aimed: at(5),
      status: 'delayed',
      mission: 'ZOZO',
      platform: '2',
    }),
  ],
  messages: [message],
  lines: [T9, BUS, RER],
  last_update: '2026-12-12T08:59:30+00:00',
  errors: [] as string[],
  friendly_name: 'Gare Démo Prochain départ',
  device_class: 'timestamp',
};

/**
 * Forme v1 : écrite en entier, sans rien reprendre de V01. Une clé v0.1 qui
 * disparaîtrait de la v1 ne serait sinon jamais vue par le test du contrat.
 *
 * Elle porte aussi des clés que l'intégration publie déjà sans que les cartes
 * les lisent (`next_poll`, `walk.source`, `interest`, `freshness`,
 * `observed_at`…) : une carte doit les ignorer sans rien changer à son rendu.
 */
const V1_LINES = {
  T9: {
    line_id: 'C09001',
    line_name: 'Tramway 9',
    line_label: 'T9',
    mode: 'tram',
    network: 'Tramway',
    operator: 'Démo',
    color: '#5B9BD5',
    text_color: '#000000',
  },
  BUS: {
    line_id: 'C09002',
    line_name: 'Bus 999',
    line_label: '999',
    mode: 'bus',
    network: 'Bus',
    operator: 'Démo',
    color: '#82C8E6',
    text_color: '#000000',
  },
  RER: {
    line_id: 'C09003',
    line_name: 'RER Z',
    line_label: 'RER Z',
    mode: 'rail',
    network: 'RER',
    operator: 'Démo',
    color: '#5291CE',
    text_color: '#FFFFFF',
  },
};

export const V1 = {
  idf_mobilite: true,
  contract_version: 1,
  stop_name: 'Gare Démo',
  commune: 'Ville Démo',
  monitoring_refs: [QUAY],
  departures: [
    {
      ...V1_LINES.T9,
      line_ref: 'STIF:Line::C09001:',
      destination: 'Porte Démo',
      direction: '',
      expected: at(2),
      aimed: at(2),
      delay: 0,
      status: 'onTime',
      realtime: true,
      platform: null,
      at_stop: false,
      mission: null,
      train_number: null,
      stop_ref: QUAY,
      running: true,
      leave_at: leaveAt(-5),
      observed_at: at(-1),
    },
    {
      ...V1_LINES.BUS,
      line_ref: 'STIF:Line::C09002:',
      destination: 'Porte Démo',
      direction: '',
      expected: at(4),
      aimed: at(4),
      delay: 0,
      status: 'cancelled',
      realtime: true,
      platform: null,
      at_stop: false,
      mission: null,
      train_number: null,
      stop_ref: QUAY,
      running: false,
      leave_at: leaveAt(-3),
      observed_at: at(-1),
    },
    {
      ...V1_LINES.RER,
      line_ref: 'STIF:Line::C09003:',
      destination: 'Porte Démo',
      direction: '',
      expected: at(9),
      aimed: at(5),
      delay: 4,
      status: 'delayed',
      realtime: true,
      platform: '2',
      at_stop: false,
      mission: 'ZOZO',
      train_number: null,
      stop_ref: QUAY,
      running: true,
      leave_at: leaveAt(2),
      observed_at: at(-1),
    },
  ],
  messages: [
    {
      id: 'demo-1',
      channel: 'Perturbation',
      severity: 'perturbation',
      title: 'Trafic interrompu',
      text: 'Aucun train entre Gare Démo et Porte Démo.',
      lines: ['C09003'],
      line_names: ['RER Z'],
      valid_until: null,
      effect: 'NO_SERVICE',
      source: 'navitia',
      category: 'interrupted',
      scope: 'line',
    },
  ],
  lines: [
    { ...V1_LINES.T9, traffic_status: 'ok' },
    { ...V1_LINES.BUS, traffic_status: 'ok' },
    { ...V1_LINES.RER, traffic_status: 'stop' },
  ],
  last_update: '2026-12-12T08:59:30+00:00',
  errors: [] as string[],
  friendly_name: 'Gare Démo Prochain départ',
  device_class: 'timestamp',
  traffic_status: 'stop',
  polling: true,
  next_poll: '2026-12-12T09:00:30+00:00',
  walk: { minutes: 7, distance_m: 550, margin: 2, warn_before: 5, source: 'estimate' },
  interest: 'hot',
  interest_reason: 'window',
  poll_interval: 60,
  freshness: 'fresh',
  data_age: 30,
  sync_mode: 'timed',
  sync_until: '2026-12-12T11:00:00+00:00',
};

/**
 * Les clés que l'intégration publie sans que les cartes de départ et de
 * trafic les lisent : les retirer de V1 ne doit rien changer à leur rendu.
 * La carte collecte, elle, lit les clés de collecte (`interest`, `sync_mode`…).
 * `sync_mode` n'y figure pas : toutes les cartes le lisent (`syncOff`).
 */
export const V1_UNREAD = {
  stop: [
    'next_poll',
    'interest',
    'interest_reason',
    'poll_interval',
    'freshness',
    'data_age',
    'sync_until',
  ],
  walk: ['source'],
  departure: ['observed_at'],
};

/** Les clés v0.1 que les cartes lisent : aucune ne doit disparaître d'une version à l'autre. */
export const V01_KEYS = {
  stop: [
    'idf_mobilite',
    'stop_name',
    'commune',
    'departures',
    'messages',
    'lines',
    'last_update',
    'errors',
  ],
  departure: Object.keys(V01.departures[0]!),
  message: Object.keys(message),
  line: Object.keys(T9),
};
