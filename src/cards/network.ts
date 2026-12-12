import { css, html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { t, tn } from '../localize';
import { IdfBaseCard } from '../core/base-card';
import {
  assertDeviceList,
  boolField,
  computeHelper,
  configForm,
  deviceField,
  grid,
  textField,
  themeField,
  type ConfigForm,
} from '../core/editor';
import type { HomeAssistant } from '../core/ha-types';
import { parseLine } from '../core/parse';
import { resolveStops } from '../core/resolve';
import {
  lineStatus,
  messagesForLine,
  trafficIcon,
  worst,
  type TrafficKey,
  type TrafficStatus,
} from '../core/traffic';
import type { IdfCardConfig, LineInfo, RenderCtx, StopView, TrafficMessage } from '../core/types';
import { lineText, messageList, modeOf, notice } from '../core/ui/parts';
import { IdfMobiliteTrafficCard, hasBanner, lineRow, stopProblems, syncBanners } from './traffic';

export const TAG = 'idf-mobilite-network-card';

export interface NetworkConfig extends IdfCardConfig {
  only_disrupted?: boolean;
  show_messages?: boolean;
}

/** Les options par défaut : une seule source pour la carte et pour son éditeur. */
export const NETWORK_DEFAULTS = {
  only_disrupted: false,
  show_messages: true,
} as const satisfies Partial<NetworkConfig>;

/**
 * L'ordre des groupes : métro, RER, train, tram, bus, puis le câble. Le
 * groupe d'une ligne est le libellé de son mode (`modeOf`, seule table mode →
 * libellé) : un mode inconnu tombe avec le bus, comme son pictogramme.
 */
const GROUPS = ['metro', 'rer', 'rail', 'tram', 'bus', 'cable'].map((k) => t(`mode.${k}`));

/** Un message, quel que soit l'arrêt qui le publie : son identifiant, sinon titre et texte. */
const messageKey = (m: TrafficMessage): string => m.id || `${m.title}|${m.text}`;

/** Une ligne du réseau suivi, fusionnée entre arrêts. */
interface NetworkRow {
  /** `line_id`, sinon `line_ref` : deux lignes inconnues ne fusionnent pas. */
  key: string;
  line: LineInfo;
  status: TrafficStatus;
  msgs: TrafficMessage[];
  group: string;
}

/** Vrai si `next` est plus grave que `current` ; à gravité égale, l'interruption partielle l'emporte. */
const graver = (next: TrafficStatus, current: TrafficStatus): boolean =>
  worst(current.key, next.key) !== current.key ||
  (next.key === current.key && next.label === t('traffic.partial'));

/**
 * Les lignes de tous les arrêts exploitables, fusionnées par `line_id`
 * (repli `line_ref`), chacune avec le pire des états calculés arrêt par
 * arrêt et ses messages sans doublon ; puis les messages de portée réseau,
 * sans doublon entre arrêts. Un arrêt sans attribut `lines` retrouve ses
 * lignes dans ses départs, comme la carte trafic.
 */
export function networkView(
  stops: readonly StopView[],
  now: number
): { rows: NetworkRow[]; network: TrafficMessage[] } {
  const merged = new Map<string, { row: NetworkRow; msgs: Map<string, TrafficMessage> }>();
  const network = new Map<string, TrafficMessage>();
  for (const stop of stops) {
    const data = stop.data;
    if (!data) continue;
    const own: [string, LineInfo][] =
      data.lines.length > 0
        ? data.lines.map((l) => [l.line_id, l])
        : data.departures.map((d) => [d.line_id || d.line_ref, parseLine({ ...d })]);
    const seen = new Set<string>();
    for (const [key, line] of own) {
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const status = lineStatus(line, data.messages, data.departures, data.errors, now);
      const msgs = messagesForLine(data.messages, line.line_id);
      const entry = merged.get(key);
      if (!entry) {
        const row = { key, line, status, msgs: [], group: modeOf(line).label };
        merged.set(key, { row, msgs: new Map(msgs.map((m) => [messageKey(m), m])) });
        continue;
      }
      if (graver(status, entry.row.status)) entry.row.status = status;
      for (const m of msgs) entry.msgs.set(messageKey(m), m);
    }
    for (const m of data.messages) if (m.scope === 'network') network.set(messageKey(m), m);
  }
  const rows = [...merged.values()].map(({ row, msgs }) => {
    row.msgs = [...msgs.values()];
    return row;
  });
  // oxlint-disable-next-line unicorn/no-array-sort -- le tableau trié est une copie fraîche, et toSorted est hors de lib ES2022 (voir AGENTS.md) : rien ne le polyfille dans un navigateur ancien.
  rows.sort(
    (a, b) =>
      GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) ||
      lineText(a.line).localeCompare(lineText(b.line), 'fr', { numeric: true })
  );
  return { rows, network: [...network.values()] };
}

/** Un arrêt dont la carte ne voit pas les lignes : introuvable, indisponible ou en chargement. */
const blind = (s: StopView): boolean => !s.data;

/**
 * Le résumé de tête et sa couleur. « Trafic normal » seulement si aucune
 * ligne n'est perturbée ni d'état inconnu, et si tous les arrêts sont lus :
 * les lignes d'un arrêt sans données ne sont pas comptées, et le résumé le dit.
 */
function summary(
  rows: readonly NetworkRow[],
  stops: readonly StopView[]
): { key: TrafficKey; text: string } {
  const disrupted = rows.filter((r) => r.status.key === 'warn' || r.status.key === 'stop');
  const unknown = rows.filter((r) => r.status.key === 'unknown').length;
  const missing = stops.filter(blind).length;
  const parts: string[] = [];
  if (disrupted.length) parts.push(tn('network_card.disrupted', disrupted.length));
  if (unknown) parts.push(tn('network_card.unknown', unknown));
  if (missing) parts.push(tn('network_card.stops_missing', missing));
  if (parts.length === 0) return { key: 'ok', text: tn('network_card.normal', rows.length) };
  const key = disrupted.map((r) => r.status.key).reduce<TrafficKey>(worst, 'unknown');
  return { key, text: parts.join(' · ') };
}

/** Les rangées affichées, `only_disrupted` appliqué : un état inconnu n'est pas « normal ». */
const shownRows = (rows: NetworkRow[], config: NetworkConfig): NetworkRow[] =>
  config.only_disrupted === true ? rows.filter((r) => r.status.key !== 'ok') : rows;

/** Les rangées regroupées par mode, dans l'ordre déjà trié. */
function byMode(rows: readonly NetworkRow[]): { label: string; rows: NetworkRow[] }[] {
  const groups: { label: string; rows: NetworkRow[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last?.label === row.group) last.rows.push(row);
    else groups.push({ label: row.group, rows: [row] });
  }
  return groups;
}

/** Vue d'ensemble du trafic de toutes les lignes suivies, sans doublon. */
export class IdfMobiliteNetworkCard extends IdfBaseCard<NetworkConfig> {
  static override styles = [
    IdfMobiliteTrafficCard.styles,
    css`
      .summary {
        padding: 6px 16px 10px;
      }
      .summary .st {
        font-weight: 700;
      }
      .mode-head,
      .net-head {
        margin: 0;
        padding: 10px 16px 4px;
        border-top: 1px solid var(--idf-line);
        font-size: 0.8em;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--idf-muted);
      }
      ul.rows {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .mode-head + ul.rows > li:first-child > .tl {
        border-top: none;
      }
      .net ul.messages {
        padding: 0 16px 8px;
      }
    `,
  ];

  static getConfigForm(): ConfigForm {
    const form = configForm(
      [
        // Facultatif : sans appareil, la carte suit tous les arrêts de l'intégration.
        { ...deviceField(true), required: false },
        textField('title'),
        grid([
          themeField,
          boolField('only_disrupted', NETWORK_DEFAULTS.only_disrupted),
          boolField('show_messages', NETWORK_DEFAULTS.show_messages),
        ]),
      ],
      assertDeviceList
    );
    // L'aide commune dit « l'appareil de l'arrêt » ; ici, le champ peut rester vide.
    return {
      ...form,
      computeHelper: (s) =>
        s.name === 'device_id' ? t('editor.device_id_all_helper') : computeHelper(s),
    };
  }

  /** Sans appareil : la carte neuve suit d'emblée tous les arrêts. */
  static getStubConfig(): Partial<NetworkConfig> {
    return { theme: 'light' };
  }

  protected defaults(): Partial<NetworkConfig> {
    return { ...NETWORK_DEFAULTS };
  }

  protected override defaultTitle(): string {
    return t('network_card.title');
  }

  protected override resolve(hass: HomeAssistant, config: NetworkConfig): StopView[] {
    return resolveStops(hass, config, { discover: true });
  }

  protected override noStopText(): string {
    return t('network_card.no_stop');
  }

  /**
   * En unités de 50 px : l'en-tête, le résumé, les bandeaux d'arrêt, les
   * en-têtes de mode, la section réseau et les lignes affichées. Calculé
   * depuis `hass` et la configuration, sans état écrit pendant le rendu.
   */
  override getCardSize(): number {
    const { hass, config } = this;
    if (!hass || !config) return 3;
    const now = Date.now();
    const stops = this.resolve(hass, config);
    const { rows, network } = networkView(stops, now);
    const shown = shownRows(rows, config);
    const units =
      1 +
      shown.length +
      byMode(shown).length * 0.5 +
      stops.filter((s) => hasBanner(s, now)).length +
      syncBanners(stops) +
      (config.show_messages !== false && network.length > 0 ? 1 : 0);
    return 1 + Math.ceil(units * 0.8);
  }

  protected renderBody(ctx: RenderCtx<NetworkConfig>): TemplateResult {
    const problems = [
      ...this.syncNotice(ctx),
      ...stopProblems(ctx, (data) => this.stateNotices(data, ctx)),
    ];
    const { rows, network } = networkView(ctx.stops, ctx.now);
    if (rows.length === 0) {
      return problems.length ? html`${problems}` : notice(t('network_card.no_line'));
    }
    const head = summary(rows, ctx.stops);
    const messages = ctx.config.show_messages !== false;
    const more = 'network:all';
    // Sans titre de carte (pas de h2), les titres de section montent d'un
    // niveau : un lecteur d'écran ne voit pas de niveau sauté.
    const title = typeof ctx.config.title === 'string' ? ctx.config.title : this.defaultTitle();
    const heading = (cls: string, label: string): TemplateResult =>
      title ? html`<h3 class=${cls}>${label}</h3>` : html`<h2 class=${cls}>${label}</h2>`;
    return html`${problems}
      <div class="summary">
        <span class="st ${head.key}"
          ><ha-icon icon=${trafficIcon(head.key)} aria-hidden="true"></ha-icon>${head.text}</span
        >
      </div>
      ${
        messages && network.length > 0
          ? html`<section class="net">
              ${heading('net-head', t('network_card.network'))}
              ${messageList(network, { open: ctx.isOpen(more), toggle: () => ctx.toggle(more) })}
            </section>`
          : nothing
      }
      ${repeat(
        byMode(shownRows(rows, ctx.config)),
        (g) => g.label,
        (g) =>
          html`${heading('mode-head', g.label)}
            <ul class="rows" role="list">
              ${repeat(
                g.rows,
                (r) => r.key,
                (r) =>
                  html`<li>
                    ${lineRow(r.line, messages ? r.msgs : [], r.status, ctx, `line:${r.key}`)}
                  </li>`
              )}
            </ul>`
      )}`;
  }
}
