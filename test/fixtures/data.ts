/**
 * Fabriques de données synthétiques dans la forme exacte publiée par
 * l'intégration `idf_mobilite` (sensor.py et parser.py) : noms des champs,
 * types, `null` là où l'intégration écrit `None`.
 */

/** 12 décembre 2026, 10:00 à Paris. */
export const NOW = new Date('2026-12-12T09:00:00Z').getTime();

/** Un horaire ISO à `minutes` de NOW (30 s de marge, pour l'arrondi vers le bas). */
export const inMinutes = (minutes: number): string =>
  new Date(NOW + minutes * 60_000 + 30_000).toISOString();

/**
 * Une heure de départ conseillée (`leave_at`) à `minutes` pile de NOW :
 * l'intégration l'arrondit à la minute, et les cartes comptent les minutes
 * qui restent vers le haut, comme elle.
 */
export const leaveAt = (minutes: number): string => new Date(NOW + minutes * 60_000).toISOString();

export const LINES = {
  m14: {
    line_id: 'C01384',
    line_name: 'Métro 14',
    line_label: '14',
    mode: 'metro',
    network: 'Métro',
    operator: 'RATP',
    color: '#62259D',
    text_color: '#FFFFFF',
  },
  rerB: {
    line_id: 'C01743',
    line_name: 'RER B',
    line_label: 'RER B',
    mode: 'rail',
    network: 'RER',
    operator: 'RATP',
    color: '#5291CE',
    text_color: '#FFFFFF',
  },
  t3a: {
    line_id: 'C01391',
    line_name: 'Tramway 3a',
    line_label: 'T3a',
    mode: 'tram',
    network: 'Tramway',
    operator: 'RATP',
    color: '#FF7E2E',
    text_color: '#FFFFFF',
  },
  bus: {
    line_id: 'C00001',
    line_name: 'Bus 1001',
    line_label: '1001',
    mode: 'bus',
    network: 'Bus',
    operator: 'Démo',
    color: '#82C8E6',
    text_color: '#000000',
  },
  transilien: {
    line_id: 'C01730',
    line_name: 'Train P',
    line_label: 'P',
    mode: 'rail',
    network: 'Transilien',
    operator: 'SNCF',
    color: '#C4A4CC',
    text_color: '#000000',
  },
  cable: {
    line_id: 'C09999',
    line_name: 'Câble 1',
    line_label: 'C1',
    mode: 'cableway',
    network: 'Câble',
    operator: 'Démo',
    color: '#00A88F',
    text_color: '#FFFFFF',
  },
} as const;

export type LineKey = keyof typeof LINES;

export function dep(line: LineKey, minutes: number, extra: Record<string, unknown> = {}) {
  return {
    ...LINES[line],
    line_ref: `STIF:Line::${LINES[line].line_id}:`,
    destination: 'Destination démo',
    direction: '',
    expected: inMinutes(minutes),
    aimed: null,
    delay: null,
    status: 'onTime',
    realtime: true,
    platform: null,
    at_stop: false,
    mission: null,
    train_number: null,
    stop_ref: 'STIF:StopPoint:Q:00000:',
    ...extra,
  };
}

export function msg(lines: LineKey[], extra: Record<string, unknown> = {}) {
  return {
    id: `msg-${lines.join('-')}-${typeof extra.severity === 'string' ? extra.severity : 'perturbation'}`,
    channel: 'Perturbation',
    severity: 'perturbation',
    title: 'Travaux',
    text: 'Trafic ralenti\nentre deux stations.',
    lines: lines.map((l) => LINES[l].line_id),
    line_names: lines.map((l) => LINES[l].line_name),
    valid_until: null,
    effect: null,
    source: 'siri',
    ...extra,
  };
}

export function stopAttributes(extra: Record<string, unknown> = {}) {
  return {
    idf_mobilite: true,
    stop_name: 'Châtelet - Les Halles',
    commune: 'Paris',
    monitoring_refs: ['STIF:StopPoint:Q:00000:'],
    departures: [],
    messages: [],
    lines: [],
    last_update: '2026-12-12T08:59:30+00:00',
    errors: [],
    friendly_name: 'Châtelet - Les Halles Prochain départ',
    device_class: 'timestamp',
    ...extra,
  };
}
