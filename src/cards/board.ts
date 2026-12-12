import { css, html, nothing, type TemplateResult } from 'lit';
import { t, tn } from '../localize';
import { IdfBaseCard, type GridOptions } from '../core/base-card';
import {
  boardRows,
  clampInt,
  paused,
  staleDeparture,
  syncOff,
  upcoming,
  type BoardRow,
  type Layout,
} from '../core/departures';
import {
  assertDeviceList,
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
import { isRunning, leaveLabel } from '../core/time';
import { currentMessages, stopStatus } from '../core/traffic';
import type {
  Departure,
  IdfCardConfig,
  LineInfo,
  RenderCtx,
  StopData,
  StopView,
  TrafficMessage,
} from '../core/types';
import {
  leaveChip,
  lineName,
  linePicto,
  messageList,
  notice,
  picto,
  srOnly,
  timeCell,
} from '../core/ui/parts';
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
  show_leave?: boolean;
}

/** Les options par défaut : une seule source pour la carte et pour son éditeur. */
export const BOARD_DEFAULTS = {
  layout: 'grouped',
  max_departures: 8,
  times_per_row: 2,
  show_messages: true,
  show_platform: true,
  show_clock: true,
  show_mission: true,
  show_leave: true,
} as const satisfies Partial<BoardConfig>;

/** Les lignes touchées par des messages, dans l'ordre des messages, sans doublon. */
function affectedLines(data: StopData, messages: readonly TrafficMessage[]): LineInfo[] {
  const known = new Map<string, LineInfo>();
  for (const l of [...data.lines, ...data.departures]) {
    if (l.line_id && !known.has(l.line_id)) known.set(l.line_id, l);
  }
  const out = new Map<string, LineInfo>();
  for (const m of messages) {
    for (const id of m.lines) {
      const line = known.get(id);
      if (line && !out.has(id)) out.set(id, line);
    }
  }
  return [...out.values()];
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
        flex-wrap: wrap;
        gap: 0 8px;
        margin: 0;
        padding: 10px 16px 6px;
        font-weight: 700;
        font-size: 1.05em;
      }
      .commune,
      .walk {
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
        color: var(--idf-muted);
      }
      .info {
        min-width: 0;
      }
      .dest {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 700;
        font-size: 1.05em;
      }
      .sub {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 8px;
        align-items: center;
      }
      .sub:empty {
        display: none;
      }
      .mission {
        padding: 0 5px;
        border: 1px solid currentColor;
        border-radius: 4px;
        font-size: 0.72em;
        color: var(--idf-muted);
        font-weight: 700;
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
        line-height: 1.1;
      }
      .platform small {
        display: block;
        font-size: 0.6em;
        font-weight: 700;
        text-transform: uppercase;
      }
      .times {
        display: flex;
        gap: 14px;
        justify-content: flex-end;
      }
      .banner-lines {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .banner-lines .lp {
        height: 20px;
        min-width: 20px;
        font-size: 12px;
      }
      .banner-lines .lp.metro {
        width: 20px;
      }
      .banner-lines .lp.tram {
        border-top-width: 3px;
        border-bottom-width: 3px;
      }
      /*
       * Colonne de la largeur d'un téléphone : la destination passe sur deux
       * lignes au plus, le second horaire disparaît, la voie perd son libellé
       * et la mission reste sous la destination. Sans cela, la destination
       * tombait à trois lettres et la mission disparaissait.
       */
      @container (max-width: 420px) {
        .row {
          gap: 8px;
          padding: 8px 12px;
        }
        .dest {
          white-space: normal;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
        }
        .times {
          gap: 8px;
        }
        .times .tc + .tc {
          display: none;
        }
        .platform small {
          display: none;
        }
      }
    `,
  ];

  static getConfigForm(): ConfigForm {
    const d = BOARD_DEFAULTS;
    return configForm(
      [
        deviceField(true),
        textField('title'),
        grid([
          themeField,
          {
            name: 'layout',
            default: d.layout,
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
          numberField('max_departures', 1, 30, d.max_departures),
          numberField('times_per_row', 1, 4, d.times_per_row),
        ]),
        grid([
          boolField('show_messages', d.show_messages),
          boolField('show_platform', d.show_platform),
          boolField('show_clock', d.show_clock),
          boolField('show_mission', d.show_mission),
          boolField('show_leave', d.show_leave),
        ]),
      ],
      assertDeviceList
    );
  }

  static getStubConfig(hass?: HomeAssistant): Partial<BoardConfig> {
    const device = firstStopDevice(hass);
    return { device_id: device ? [device] : [], layout: 'grouped', theme: 'dark' };
  }

  protected defaults(): Partial<BoardConfig> {
    return { ...BOARD_DEFAULTS };
  }

  /**
   * En unités de 50 px (vue « masonry ») : l'en-tête, puis par arrêt son nom
   * et ses rangées (environ 40 px chacune). Borné, pour qu'un réglage extrême
   * ne réserve pas un écran entier.
   */
  override getCardSize(): number {
    const config = this.config;
    if (!config) return 3;
    // Même règle que la résolution : les appareils, s'il y en a, priment.
    const stops = configuredDevices(config).length || configuredEntities(config).length;
    const rows = clampInt(config.max_departures, 1, 30, BOARD_DEFAULTS.max_departures);
    // Le bandeau unique « Synchronisation désactivée » (`syncNotice`), connu
    // seulement avec `hass`.
    const hass = this.hass;
    const banner = hass ? this.resolve(hass, config).some((s) => s.data && syncOff(s.data)) : false;
    return Math.min(40, 1 + (banner ? 1 : 0) + Math.max(1, stops) * (1 + Math.ceil(rows * 0.8)));
  }

  /** Sous six colonnes, la destination n'a plus de place à côté de deux horaires. */
  override getGridOptions(): GridOptions {
    return { columns: 12, min_columns: 6, rows: 'auto' };
  }

  protected renderBody(ctx: RenderCtx<BoardConfig>): TemplateResult {
    // Synchronisation désactivée : un bandeau pour la carte, pas un par arrêt.
    return html`${this.syncNotice(ctx)}${ctx.stops.map((stop) => this.section(ctx, stop))}`;
  }

  private section(ctx: RenderCtx<BoardConfig>, stop: StopView): TemplateResult {
    if (stop.status === 'missing') {
      return html`<div class="section">
        ${notice(t('common.stop_missing', { ref: stop.name }), 'problem')}
      </div>`;
    }
    const data = stop.data;
    const c = ctx.config;
    // La clé du catalogue exige les minutes : une distance seule n'est pas affichée.
    const walk = c.show_leave !== false ? data?.walk : null;
    const minutes = walk?.minutes;
    const distance = walk?.distance_m;
    const header = html`<h3 class="stop-head">
      <span>${stop.name}</span>
      ${data?.commune ? html`<span class="commune">${data.commune}</span>` : nothing}
      ${
        minutes !== null && minutes !== undefined
          ? html`<span class="walk"
              >${
                distance !== null && distance !== undefined
                  ? t('common.walk_distance', { n: minutes, m: Math.round(distance) })
                  : t('common.walk', { n: minutes })
              }</span
            >`
          : nothing
      }
    </h3>`;
    if (!data) {
      return html`<div class="section">
        ${header}${notice(ctx.loading && stop.pending ? t('common.loading') : t('common.unavailable'))}
      </div>`;
    }

    const layout: Layout = c.layout === 'list' ? 'list' : 'grouped';
    const rows = boardRows(
      upcoming(data.departures, ctx.now),
      layout,
      clampInt(c.max_departures, 1, 30, BOARD_DEFAULTS.max_departures),
      clampInt(c.times_per_row, 1, 4, BOARD_DEFAULTS.times_per_row)
    );
    const stale = staleDeparture(data, ctx.now);
    const notices = this.stateNotices(data, ctx);
    // Interrogation suspendue ou synchronisation désactivée : son bandeau dit déjà pourquoi rien ne s'affiche.
    const empty = paused(data, ctx.now) ? nothing : notice(t('board.no_departure'));
    return html`<div class="section">
      ${header}${notices} ${rows.length ? rows.map((r) => this.row(ctx, r, stale)) : empty}
      ${c.show_messages === false ? nothing : this.banner(ctx, stop.entityId ?? stop.ref, data)}
    </div>`;
  }

  private row(
    ctx: RenderCtx<BoardConfig>,
    row: BoardRow,
    stale: (d: Departure) => boolean
  ): TemplateResult {
    const c = ctx.config;
    const { first, departures, platforms } = row;
    // Aucun passage de la rangée ne roule (supprimé, parti, non desservi…).
    const cancelled = !departures.some(isRunning);
    const showLeave = c.show_leave !== false;
    const mission = c.show_mission !== false && first.mission;
    const platformLabel = first.mode === 'rail' ? t('common.platform') : t('common.quay');
    return html`<div class="row ${cancelled ? 'cancelled' : ''}">
      ${picto(first)}
      <span class="info"
        ><span class="dest">${first.destination}</span
        ><span class="sub"
          >${mission ? html`<span class="mission">${first.mission}</span>` : nothing}${
            showLeave ? leaveChip(departures, ctx.now, false) : nothing
          }</span
        ></span
      >
      ${
        c.show_platform !== false && platforms
          ? html`<span class="platform" title=${platformLabel}
              ><small aria-hidden="true">${platformLabel}</small
              >${srOnly(`${platformLabel} `)}${platforms}</span
            >`
          : html`<span></span>`
      }
      <span class="times"
        >${departures.map((d) =>
          timeCell(d, ctx.now, ctx.timeZone, {
            stale: stale(d),
            late: showLeave && leaveLabel(d, ctx.now)?.kind === 'late',
          })
        )}</span
      >
    </div>`;
  }

  /**
   * Le bandeau des messages : son libellé nomme les lignes touchées (un
   * compte de messages bruts ne dit rien à l'usager, et montait à plusieurs
   * centaines), et la liste dépliée s'arrête à quelques messages. Les
   * messages expirés à l'heure du rendu ne comptent ni ne s'affichent.
   */
  private banner(
    ctx: RenderCtx<BoardConfig>,
    key: string,
    data: StopData
  ): TemplateResult | typeof nothing {
    const messages = currentMessages(data.messages, ctx.now);
    if (messages.length === 0) return nothing;
    const open = ctx.isOpen(key);
    // Avec l'heure : une interruption que dément un passage temps réel est
    // partielle, comme sur la tuile et la carte trafic.
    const status = stopStatus(data, ctx.now);
    const lines = affectedLines(data, messages);
    const kind = status.key === 'stop' || status.key === 'warn' ? status.key : 'info';
    const label = lines.length
      ? html`<span>${t(`board.banner_${kind}`)}</span>
          <span class="banner-lines"
            >${lines.map((l) => html`${linePicto(l)}${srOnly(` ${lineName(l)},`)}`)}</span
          >`
      : html`<span
          >${
            kind === 'info'
              ? tn('board.info', messages.length)
              : tn(
                  'board.perturbation',
                  messages.filter((m) => m.severity === 'perturbation').length || messages.length
                )
          }</span
        >`;
    const more = `${key}:all`;
    return html`<div class="banner ${kind}">
      <button
        class="toggle"
        aria-expanded=${open ? 'true' : 'false'}
        @click=${() => ctx.toggle(key)}
      >
        <ha-icon class="lead" icon=${status.icon} aria-hidden="true"></ha-icon>
        ${label}
        <ha-icon
          class="chev"
          icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}
          aria-hidden="true"
        ></ha-icon>
      </button>
      ${open ? messageList(messages, { open: ctx.isOpen(more), toggle: () => ctx.toggle(more) }) : nothing}
    </div>`;
  }
}
