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

/** Forme v1 : les mêmes clés, plus celles du contrat versionné. */
export const V1 = {
  ...V01,
  contract_version: 1,
  traffic_status: 'stop',
  polling: true,
  walk: { minutes: 7, distance_m: 550 },
  departures: [
    { ...V01.departures[0], running: true, leave_at: at(-5) },
    { ...V01.departures[1], running: false, leave_at: at(-3) },
    { ...V01.departures[2], running: true, leave_at: at(2) },
  ],
  messages: [{ ...message, category: 'interrupted', scope: 'line' }],
  lines: [
    { ...T9, traffic_status: 'ok' },
    { ...BUS, traffic_status: 'ok' },
    { ...RER, traffic_status: 'stop' },
  ],
};

/** Les clés v0.1 que les cartes lisent : aucune ne doit disparaître d'une version à l'autre. */
export const V01_KEYS = {
  stop: ['stop_name', 'commune', 'departures', 'messages', 'lines', 'last_update', 'errors'],
  departure: Object.keys(V01.departures[0]!),
  message: Object.keys(message),
  line: Object.keys(T9),
};
