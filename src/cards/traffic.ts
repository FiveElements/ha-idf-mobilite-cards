import { css, html, nothing, type TemplateResult } from 'lit';
import { t } from '../localize';
import { baseStyles } from '../core/ui/styles';
import { IdfBaseCard } from '../core/base-card';
import {
  boolField,
  configForm,
  deviceField,
  grid,
  textField,
  themeField,
  type ConfigForm,
} from '../core/editor';
import type { HomeAssistant } from '../core/ha-types';
import { firstStopDevice } from '../core/resolve';
import { compareLines, messagesForLine, trafficStatus } from '../core/traffic';
import type { Departure, IdfCardConfig, LineInfo, RenderCtx, TrafficMessage } from '../core/types';
import { messageList, notice, picto } from '../core/ui/parts';

export const TAG = 'idf-mobilite-traffic-card';

export interface TrafficConfig extends IdfCardConfig {
  hide_normal?: boolean;
}

const lineOf = (d: Departure): LineInfo => ({
  line_id: d.line_id,
  line_name: d.line_name,
  line_label: d.line_label,
  mode: d.mode,
  network: d.network,
  operator: d.operator,
  color: d.color,
  text_color: d.text_color,
});

/**
 * L'ensemble des lignes desservies par les arrêts exploitables, sans doublon,
 * et tous leurs messages. Un arrêt sans attribut `lines` (version ancienne
 * de l'intégration, entité restaurée) retrouve ses lignes dans ses départs,
 * qui les répètent.
 */
export function collectLines(ctx: RenderCtx): { lines: LineInfo[]; messages: TrafficMessage[] } {
  const lines = new Map<string, LineInfo>();
  const messages = new Map<string, TrafficMessage>();
  for (const stop of ctx.stops) {
    const data = stop.data;
    if (!data) continue;
    const own = data.lines.length > 0 ? data.lines : data.departures.map(lineOf);
    for (const line of own) {
      if (line.line_id && !lines.has(line.line_id)) lines.set(line.line_id, line);
    }
    for (const m of stop.data?.messages ?? []) messages.set(m.id || `${m.title}|${m.text}`, m);
  }
  const sorted = [...lines.values()];
  // oxlint-disable-next-line unicorn/no-array-sort -- le tableau trié est une copie fraîche, et toSorted est hors de lib ES2022 (voir AGENTS.md) : rien ne le polyfille dans un navigateur ancien.
  sorted.sort(compareLines);
  return { lines: sorted, messages: [...messages.values()] };
}

/** État du trafic des lignes de vos arrêts. */
export class IdfMobiliteTrafficCard extends IdfBaseCard<TrafficConfig> {
  static override styles = [
    baseStyles,
    css`
      .tl {
        border-top: 1px solid var(--idf-line);
      }
      .tl button.toggle {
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
      .st.info ha-icon {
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
    return configForm([
      deviceField(true),
      textField('title'),
      grid([themeField, boolField('hide_normal')]),
    ]);
  }

  static getStubConfig(hass?: HomeAssistant): Partial<TrafficConfig> {
    const device = firstStopDevice(hass);
    return { device_id: device ? [device] : [], theme: 'light' };
  }

  protected defaults(): Partial<TrafficConfig> {
    return { hide_normal: false };
  }

  protected override defaultTitle(): string {
    return t('traffic_card.title');
  }

  protected renderBody(ctx: RenderCtx<TrafficConfig>): TemplateResult {
    // Un arrêt introuvable ou indisponible est signalé, jamais passé sous
    // silence : ses lignes et ses messages manquent, et la carte ne doit pas
    // conclure « Trafic normal » ni « Aucun incident » à sa place.
    const problems = ctx.stops
      .filter((s) => !s.data)
      .map((s) =>
        s.status === 'missing'
          ? notice(t('common.stop_missing', { ref: s.ref }), 'problem')
          : notice(t('traffic_card.stop_unavailable', { name: s.name }), 'problem')
      );
    const { lines, messages } = collectLines(ctx);
    if (lines.length === 0) {
      return problems.length ? html`${problems}` : notice(t('traffic_card.no_line'));
    }
    let rows = lines.map((line) => ({ line, msgs: messagesForLine(messages, line.line_id) }));
    if (ctx.config.hide_normal === true) rows = rows.filter((r) => r.msgs.length > 0);
    if (rows.length === 0) {
      return problems.length ? html`${problems}` : notice(t('traffic_card.no_incident'));
    }
    return html`${problems}${rows.map(({ line, msgs }) => {
      const status = trafficStatus(msgs);
      const key = `line:${line.line_id}`;
      const open = msgs.length > 0 && ctx.isOpen(key);
      return html`<div class="tl">
        <button
          class="toggle"
          ?disabled=${msgs.length === 0}
          aria-expanded=${msgs.length ? (open ? 'true' : 'false') : nothing}
          @click=${() => ctx.toggle(key)}
        >
          ${picto(line)}
          <span class="st ${status.key}"
            ><ha-icon icon=${status.icon}></ha-icon>${status.label}</span
          >
          ${
            msgs.length
              ? html`<ha-icon
                  class="chev"
                  icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}
                ></ha-icon>`
              : nothing
          }
        </button>
        ${open ? messageList(msgs) : nothing}
      </div>`;
    })}`;
  }
}
