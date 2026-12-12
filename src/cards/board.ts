import { html, nothing, type TemplateResult } from 'lit';
import { t, tn } from '../localize';
import { IdfBaseCard } from '../core/base-card';
import { boardRows, clampInt, upcoming, type BoardRow, type Layout } from '../core/departures';
import {
  boolField,
  configForm,
  deviceField,
  grid,
  numberField,
  textField,
  themeField,
  type ConfigForm,
} from '../core/editor';
import type { HomeAssistant } from '../core/ha-types';
import { configuredDevices, configuredEntities, firstStopDevice } from '../core/resolve';
import { trafficStatus } from '../core/traffic';
import type { IdfCardConfig, RenderCtx, StopView, TrafficMessage } from '../core/types';
import { messageList, notice, picto, timeCell } from '../core/ui/parts';
import { css } from 'lit';
import { baseStyles } from '../core/ui/styles';

export const TAG = 'idf-mobilite-board-card';

export interface BoardConfig extends IdfCardConfig {
  layout?: Layout;
  max_departures?: number;
  times_per_row?: number;
  show_messages?: boolean;
  show_platform?: boolean;
  show_clock?: boolean;
  show_mission?: boolean;
}

/** Tableau des prochains départs, style écran en station. */
export class IdfMobiliteBoardCard extends IdfBaseCard<BoardConfig> {
  static override styles = [
    baseStyles,
    css`
      .section + .section {
        border-top: 6px solid var(--idf-sep);
      }
      .stop-head {
        display: flex;
        align-items: baseline;
        gap: 8px;
        padding: 10px 16px 6px;
        font-weight: 700;
        font-size: 1.05em;
      }
      .commune {
        font-weight: 400;
        color: var(--idf-muted);
        font-size: 0.85em;
      }
      .row {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto auto;
        align-items: center;
        gap: 10px;
        padding: 8px 16px;
        border-top: 1px solid var(--idf-line);
      }
      .row.cancelled .dest {
        text-decoration: line-through;
        opacity: 0.6;
      }
      .dest {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 700;
        font-size: 1.05em;
      }
      .mission {
        margin-left: 8px;
        padding: 0 5px;
        border: 1px solid currentColor;
        border-radius: 4px;
        font-size: 0.72em;
        color: var(--idf-muted);
        font-weight: 700;
        vertical-align: middle;
      }
      .platform {
        min-width: 24px;
        text-align: center;
        padding: 1px 6px;
        border-radius: 4px;
        background: var(--idf-fg);
        color: var(--idf-bg);
        font-weight: 800;
        font-size: 0.9em;
      }
      .times {
        display: flex;
        gap: 14px;
        justify-content: flex-end;
      }
    `,
  ];

  static getConfigForm(): ConfigForm {
    return configForm([
      deviceField(true),
      textField('title'),
      grid([
        themeField,
        {
          name: 'layout',
          selector: {
            select: {
              mode: 'dropdown',
              options: (['grouped', 'list'] as const).map((value) => ({
                value,
                label: t(`editor.layout_${value}`),
              })),
            },
          },
        },
        numberField('max_departures', 1, 30),
        numberField('times_per_row', 1, 4),
      ]),
      grid([
        boolField('show_messages'),
        boolField('show_platform'),
        boolField('show_clock'),
        boolField('show_mission'),
      ]),
    ]);
  }

  static getStubConfig(hass?: HomeAssistant): Partial<BoardConfig> {
    const device = firstStopDevice(hass);
    return { device_id: device ? [device] : [], layout: 'grouped', theme: 'dark' };
  }

  protected defaults(): Partial<BoardConfig> {
    return {
      layout: 'grouped',
      max_departures: 8,
      times_per_row: 2,
      show_messages: true,
      show_platform: true,
      show_clock: true,
      show_mission: true,
    };
  }

  override getCardSize(): number {
    const config = this.config;
    if (!config) return 3;
    // Même règle que la résolution : les appareils, s'il y en a, priment.
    const stops = configuredDevices(config).length || configuredEntities(config).length;
    return 2 + Math.max(1, stops) * 4;
  }

  protected renderBody(ctx: RenderCtx<BoardConfig>): TemplateResult {
    return html`${ctx.stops.map((stop) => this.section(ctx, stop))}`;
  }

  private section(ctx: RenderCtx<BoardConfig>, stop: StopView): TemplateResult {
    if (stop.status === 'missing') {
      return html`<div class="section">
        ${notice(t('common.stop_missing', { ref: stop.ref }), 'problem')}
      </div>`;
    }
    const data = stop.data;
    const header = html`<div class="stop-head">
      <span>${stop.name}</span>
      ${data?.commune ? html`<span class="commune">${data.commune}</span>` : nothing}
    </div>`;
    if (!data) return html`<div class="section">${header}${notice(t('common.unavailable'))}</div>`;

    const c = ctx.config;
    const layout: Layout = c.layout === 'list' ? 'list' : 'grouped';
    const rows = boardRows(
      upcoming(data.departures, ctx.now),
      layout,
      clampInt(c.max_departures, 1, 30, 8),
      clampInt(c.times_per_row, 1, 4, 2)
    );
    return html`<div class="section">
      ${header} ${rows.length ? rows.map((r) => this.row(ctx, r)) : notice(t('board.no_departure'))}
      ${c.show_messages === false ? nothing : this.banner(ctx, stop.entityId ?? stop.ref, data.messages)}
    </div>`;
  }

  private row(ctx: RenderCtx<BoardConfig>, row: BoardRow): TemplateResult {
    const c = ctx.config;
    const { first, departures, platforms } = row;
    const cancelled = departures.every((d) => d.status === 'cancelled');
    return html`<div class="row ${cancelled ? 'cancelled' : ''}">
      ${picto(first)}
      <span class="dest"
        >${first.destination}${
          c.show_mission !== false && first.mission
            ? html`<span class="mission">${first.mission}</span>`
            : nothing
        }</span
      >
      ${
        c.show_platform !== false && platforms
          ? html`<span class="platform" title=${t('common.platform')}>${platforms}</span>`
          : html`<span></span>`
      }
      <span class="times">${departures.map((d) => timeCell(d, ctx.now, ctx.timeZone))}</span>
    </div>`;
  }

  private banner(
    ctx: RenderCtx<BoardConfig>,
    key: string,
    messages: TrafficMessage[]
  ): TemplateResult | typeof nothing {
    if (messages.length === 0) return nothing;
    const open = ctx.isOpen(key);
    const status = trafficStatus(messages);
    const perturbations = messages.filter((m) => m.severity === 'perturbation').length;
    const label =
      status.key === 'info'
        ? tn('board.info', messages.length)
        : tn('board.perturbation', perturbations || messages.length);
    return html`<div class="banner ${status.key}">
      <button
        class="toggle"
        aria-expanded=${open ? 'true' : 'false'}
        @click=${() => ctx.toggle(key)}
      >
        <ha-icon class="lead" icon=${status.icon}></ha-icon>
        <span>${label}</span>
        <ha-icon class="chev" icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}></ha-icon>
      </button>
      ${open ? messageList(messages) : nothing}
    </div>`;
  }
}
