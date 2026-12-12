import { css, html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { t } from '../localize';
import { baseStyles } from '../core/ui/styles';
import { IdfBaseCard } from '../core/base-card';
import {
  assertDeviceList,
  boolField,
  configForm,
  deviceField,
  grid,
  textField,
  themeField,
  type ConfigForm,
} from '../core/editor';
import type { HomeAssistant } from '../core/ha-types';
import { pollingSuspended, showsStale, syncOff, trafficUnverified } from '../core/departures';
import { parseLine } from '../core/parse';
import { firstStopDevice, resolveStops } from '../core/resolve';
import {
  compareLines,
  currentMessages,
  lineStatus,
  messagesForLine,
  type TrafficStatus,
} from '../core/traffic';
import type {
  Departure,
  IdfCardConfig,
  LineInfo,
  RenderCtx,
  StopData,
  StopView,
  TrafficMessage,
} from '../core/types';
import { messageList, notice, picto } from '../core/ui/parts';

export const TAG = 'idf-mobilite-traffic-card';

export interface TrafficConfig extends IdfCardConfig {
  hide_normal?: boolean;
}

/** Les options par défaut : une seule source pour la carte et pour son éditeur. */
export const TRAFFIC_DEFAULTS = { hide_normal: false } as const satisfies Partial<TrafficConfig>;

// Une ligne reconstruite depuis un départ passe par la même relecture que
// l'attribut `lines` : un champ ajouté à `LineInfo` ne peut pas être oublié ici.
const lineOf = (d: Departure): LineInfo => parseLine({ ...d });

/**
 * L'ensemble des lignes desservies par les arrêts exploitables, sans doublon,
 * et tous leurs messages encore valides à `now`, départs et erreurs. Un arrêt
 * sans attribut `lines` (version ancienne de l'intégration, entité restaurée)
 * retrouve ses lignes dans ses départs, qui les répètent. Une ligne sans
 * `line_id` est écartée. `verified` : les lignes desservies par au moins un
 * arrêt dont l'état du trafic est vérifié (`trafficUnverified`) ; pour les
 * autres, « Trafic normal » devient « État inconnu ».
 */
export function collectLines(
  stops: readonly StopView[],
  now: number
): {
  lines: LineInfo[];
  messages: TrafficMessage[];
  departures: Departure[];
  errors: string[];
  verified: Set<string>;
} {
  const lines = new Map<string, LineInfo>();
  const messages = new Map<string, TrafficMessage>();
  const departures: Departure[] = [];
  const errors: string[] = [];
  const verified = new Set<string>();
  for (const stop of stops) {
    const data = stop.data;
    if (!data) continue;
    const own = data.lines.length > 0 ? data.lines : data.departures.map(lineOf);
    const checked = !trafficUnverified(data, now);
    for (const line of own) {
      if (line.line_id && !lines.has(line.line_id)) lines.set(line.line_id, line);
      if (line.line_id && checked) verified.add(line.line_id);
    }
    for (const m of currentMessages(data.messages, now)) {
      messages.set(m.id || `${m.title}|${m.text}`, m);
    }
    departures.push(...data.departures);
    errors.push(...data.errors);
  }
  const sorted = [...lines.values()];
  // oxlint-disable-next-line unicorn/no-array-sort -- le tableau trié est une copie fraîche, et toSorted est hors de lib ES2022 (voir AGENTS.md) : rien ne le polyfille dans un navigateur ancien.
  sorted.sort(compareLines);
  return { lines: sorted, messages: [...messages.values()], departures, errors, verified };
}

/**
 * Les rangées affichées : chaque ligne avec ses messages et son état,
 * `hide_normal` appliqué. Une seule règle pour le rendu et pour `getCardSize`.
 */
function trafficRows(
  stops: readonly StopView[],
  config: TrafficConfig,
  now: number
): { known: number; rows: { line: LineInfo; msgs: TrafficMessage[]; status: TrafficStatus }[] } {
  const { lines, messages, departures, errors, verified } = collectLines(stops, now);
  const rows = lines.map((line) => ({
    line,
    msgs: messagesForLine(messages, line.line_id),
    status: lineStatus(line, messages, departures, errors, now, !verified.has(line.line_id)),
  }));
  // « Normal » au sens strict : un état inconnu n'est pas masqué.
  return {
    known: lines.length,
    rows: config.hide_normal === true ? rows.filter((r) => r.status.key !== 'ok') : rows,
  };
}

/**
 * Un arrêt a-t-il un bandeau en tête ? Introuvable, indisponible ou en
 * chargement, interrogation suspendue, ou relevé périmé (`stateNotices`).
 * Le bandeau de synchronisation désactivée, unique, se compte à part
 * (`syncBanners`).
 */
export const hasBanner = (s: StopView, now: number): boolean =>
  !s.data || pollingSuspended(s.data, now) || showsStale(s.data, now);

/** 1 si un arrêt a sa synchronisation désactivée (un bandeau pour la carte), sinon 0. */
export const syncBanners = (stops: readonly StopView[]): number =>
  stops.some((s) => s.data !== undefined && syncOff(s.data)) ? 1 : 0;

/**
 * Les bandeaux de tête d'une carte qui liste des lignes. Un arrêt introuvable
 * ou indisponible est signalé, jamais passé sous silence : ses lignes et ses
 * messages manquent, et la carte ne doit pas conclure « Trafic normal » ni
 * « Aucun incident » à sa place. Un arrêt dont l'interrogation est suspendue
 * et le relevé ancien l'est aussi : ses messages vieillissent ; un relevé
 * périmé a le bandeau commun aux cartes (`stateNotices` du socle). Une
 * synchronisation désactivée n'a pas de ligne par arrêt : la carte pose le
 * bandeau unique du socle (`syncNotice`) devant.
 * Toute nouvelle branche se reporte dans `hasBanner` (`getCardSize`).
 */
export function stopProblems(
  ctx: Pick<RenderCtx, 'stops' | 'loading' | 'now'>,
  stateNotices: (data: StopData) => TemplateResult[]
): TemplateResult[] {
  return ctx.stops.flatMap((s) => {
    if (s.status === 'missing')
      return [notice(t('common.stop_missing', { ref: s.name }), 'problem')];
    if (!s.data) {
      return [
        ctx.loading && s.pending
          ? notice(`${s.name} : ${t('common.loading')}`)
          : notice(t('traffic_card.stop_unavailable', { name: s.name }), 'problem'),
      ];
    }
    return pollingSuspended(s.data, ctx.now)
      ? [notice(t('traffic_card.stop_polling', { name: s.name }), 'state')]
      : stateNotices(s.data);
  });
}

/**
 * Une rangée de ligne : pictogramme, état, et ses messages à déplier sous la
 * clé `key` (état déplié du socle).
 */
export function lineRow(
  line: LineInfo,
  msgs: readonly TrafficMessage[],
  status: TrafficStatus,
  ctx: Pick<RenderCtx, 'isOpen' | 'toggle'>,
  key: string
): TemplateResult {
  const content = html`${picto(line)}
    <span class="st ${status.key}"
      ><ha-icon icon=${status.icon} aria-hidden="true"></ha-icon>${status.label}</span
    >`;
  // Sans message, rien à déplier : un simple bloc, pas un bouton
  // désactivé, qu'un lecteur d'écran annoncerait comme une commande cassée.
  if (msgs.length === 0) {
    return html`<div class="tl"><div class="static">${content}</div></div>`;
  }
  const open = ctx.isOpen(key);
  const more = `${key}:all`;
  return html`<div class="tl">
    <button class="toggle" aria-expanded=${open ? 'true' : 'false'} @click=${() => ctx.toggle(key)}>
      ${content}
      <ha-icon
        class="chev"
        icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}
        aria-hidden="true"
      ></ha-icon>
    </button>
    ${open ? messageList(msgs, { open: ctx.isOpen(more), toggle: () => ctx.toggle(more) }) : nothing}
  </div>`;
}

/** État du trafic des lignes de vos arrêts. */
export class IdfMobiliteTrafficCard extends IdfBaseCard<TrafficConfig> {
  static override styles = [
    baseStyles,
    css`
      .tl {
        border-top: 1px solid var(--idf-line);
      }
      .tl .toggle,
      .tl .static {
        display: flex;
        align-items: center;
        box-sizing: border-box;
        width: 100%;
        gap: 12px;
        padding: 8px 16px;
      }
      .st {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
      }
      .st ha-icon {
        --mdc-icon-size: 20px;
      }
      .st.ok ha-icon {
        color: var(--idf-ok);
      }
      .st.info ha-icon,
      .st.unknown ha-icon {
        color: var(--idf-info);
      }
      .st.warn ha-icon {
        color: var(--idf-warn);
      }
      .st.stop ha-icon {
        color: var(--idf-stop);
      }
      .tl ul.messages {
        padding: 0 16px 8px;
      }
    `,
  ];

  static getConfigForm(): ConfigForm {
    return configForm(
      [
        deviceField(true),
        textField('title'),
        grid([themeField, boolField('hide_normal', TRAFFIC_DEFAULTS.hide_normal)]),
      ],
      assertDeviceList
    );
  }

  static getStubConfig(hass?: HomeAssistant): Partial<TrafficConfig> {
    const device = firstStopDevice(hass);
    return { device_id: device ? [device] : [], theme: 'light' };
  }

  protected defaults(): Partial<TrafficConfig> {
    return { ...TRAFFIC_DEFAULTS };
  }

  protected override defaultTitle(): string {
    return t('traffic_card.title');
  }

  /**
   * En unités de 50 px : l'en-tête, puis environ 40 px par ligne affichée ou
   * par bandeau d'arrêt. Calculé depuis la configuration et les données, sans
   * dépendre d'un rendu antérieur.
   */
  override getCardSize(): number {
    const { hass, config } = this;
    if (!hass || !config) return 3;
    const now = Date.now();
    const stops = resolveStops(hass, config);
    const shown =
      trafficRows(stops, config, now).rows.length +
      stops.filter((s) => hasBanner(s, now)).length +
      syncBanners(stops);
    return shown ? 1 + Math.ceil(shown * 0.8) : 3;
  }

  protected renderBody(ctx: RenderCtx<TrafficConfig>): TemplateResult {
    const problems = [
      ...this.syncNotice(ctx),
      ...stopProblems(ctx, (data) => this.stateNotices(data, ctx)),
    ];
    const { known, rows } = trafficRows(ctx.stops, ctx.config, ctx.now);
    if (known === 0) {
      return problems.length ? html`${problems}` : notice(t('traffic_card.no_line'));
    }
    if (rows.length === 0) {
      return problems.length ? html`${problems}` : notice(t('traffic_card.no_incident'));
    }
    // `repeat` avec la ligne pour clé : quand une ligne sort de la liste
    // (`hide_normal`), le bouton qui a le focus reste celui de SA ligne.
    return html`${problems}${repeat(
      rows,
      (r) => r.line.line_id,
      ({ line, msgs, status }) => lineRow(line, msgs, status, ctx, `line:${line.line_id}`)
    )}`;
  }
}
