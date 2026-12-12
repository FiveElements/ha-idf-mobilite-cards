import { css, html, nothing, type TemplateResult } from 'lit';
import { t } from '../localize';
import { baseStyles } from '../core/ui/styles';
import { IdfBaseCard, type GridOptions } from '../core/base-card';
import {
  clampInt,
  filterDepartures,
  paused,
  staleDeparture,
  trafficUnverified,
  upcoming,
} from '../core/departures';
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
import { configuredDevices, firstStopDevice } from '../core/resolve';
import { isRunning } from '../core/time';
import { lineStatus } from '../core/traffic';
import type { IdfCardConfig, RenderCtx } from '../core/types';
import { leaveChip, notice, picto, timeCell } from '../core/ui/parts';

export const TAG = 'idf-mobilite-next-card';

export interface NextConfig extends IdfCardConfig {
  name?: string;
  line?: string | number;
  destination?: string;
  count?: number;
  show_leave?: boolean;
}

/** Les options par défaut : une seule source pour la carte et pour son éditeur. */
export const NEXT_DEFAULTS = { count: 2, show_leave: true } as const satisfies Partial<NextConfig>;

/** Tuile compacte du prochain passage d'une ligne. */
export class IdfMobiliteNextCard extends IdfBaseCard<NextConfig> {
  static override styles = [
    baseStyles,
    css`
      .tile {
        padding: 12px 14px;
      }
      .top {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 6px;
      }
      .name {
        font-weight: 700;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        flex: 1;
      }
      .alert {
        --mdc-icon-size: 22px;
      }
      .alert.warn {
        color: var(--idf-warn);
      }
      .alert.stop {
        color: var(--idf-stop);
      }
      .alert.info,
      .alert.unknown {
        color: var(--idf-info);
      }
      .nrow {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 4px 0;
      }
      .nrow + .nrow {
        border-top: 1px solid var(--idf-line);
      }
      .nrow .picto {
        transform: scale(0.85);
        transform-origin: left center;
      }
      .dest {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
      }
      .tile .leave {
        margin-top: 6px;
        font-size: 0.95em;
      }
      .tile .empty {
        border: 0;
        padding: 6px 0;
      }
    `,
  ];

  static getConfigForm(): ConfigForm {
    return configForm(
      [
        deviceField(false),
        textField('name'),
        grid([
          textField('line'),
          textField('destination'),
          themeField,
          numberField('count', 1, 4, NEXT_DEFAULTS.count),
          boolField('show_leave', NEXT_DEFAULTS.show_leave),
        ]),
      ],
      (config) => {
        // Le sélecteur à appareil unique ne sait pas afficher une liste (copiée
        // d'une carte tableau, par exemple) : il paraîtrait vide, et choisir un
        // appareil remplacerait la liste sans prévenir. L'éditeur passe en
        // YAML avec ce message ; la carte, elle, suit le premier appareil.
        if (Array.isArray(config.device_id)) throw new Error(t('next.device_list'));
      }
    );
  }

  /** Une liste d'appareils est ramenée à son premier élément : la tuile ne suit qu'un arrêt. */
  override setConfig(config: NextConfig): void {
    super.setConfig(
      Array.isArray(config?.device_id)
        ? { ...config, device_id: configuredDevices(config)[0] ?? '' }
        : config
    );
  }

  static getStubConfig(hass?: HomeAssistant): Partial<NextConfig> {
    return { device_id: firstStopDevice(hass) ?? '', count: NEXT_DEFAULTS.count, theme: 'dark' };
  }

  protected defaults(): Partial<NextConfig> {
    return { ...NEXT_DEFAULTS };
  }

  override getCardSize(): number {
    return 2;
  }

  override getGridOptions(): GridOptions {
    return { columns: 6, min_columns: 3, rows: 'auto' };
  }

  protected renderBody(ctx: RenderCtx<NextConfig>): TemplateResult {
    // La tuile ne suit qu'un arrêt : le premier configuré. Le socle ne
    // l'appelle qu'avec au moins un arrêt.
    const stop = ctx.stops[0]!;
    const c = ctx.config;
    const name = typeof c.name === 'string' && c.name ? c.name : stop.name;
    if (stop.status === 'missing') {
      return notice(t('common.stop_missing', { ref: stop.name }), 'problem');
    }
    const data = stop.data;
    if (!data) {
      return html`<div class="tile">
        <div class="top"><span class="name">${name}</span></div>
        ${notice(ctx.loading && stop.pending ? t('common.loading') : t('common.unavailable'))}
      </div>`;
    }
    // Comme le capteur de l'intégration, la tuile saute les passages
    // supprimés : son premier passage doit être un départ qu'on peut prendre.
    // Elle saute aussi les passages partis, manqués ou non desservis.
    const deps = filterDepartures(
      upcoming(data.departures, ctx.now).filter(isRunning),
      c.line,
      c.destination
    );
    const first = deps[0];
    const notices = [...this.syncNotice(ctx), ...this.stateNotices(data, ctx)];
    if (!first) {
      return html`<div class="tile">
        <div class="top"><span class="name">${name}</span></div>
        ${notices}${paused(data, ctx.now) ? nothing : notice(t('next.no_departure'))}
      </div>`;
    }
    // L'état publié de la ligne (`lines[].traffic_status`) est porté par
    // l'attribut `lines` ; le départ ne sert que de repli.
    const line = data.lines.find((l) => l.line_id !== '' && l.line_id === first.line_id) ?? first;
    const status = lineStatus(
      line,
      data.messages,
      data.departures,
      data.errors,
      ctx.now,
      trafficUnverified(data, ctx.now)
    );
    const shown = deps.slice(0, clampInt(c.count, 1, 4, NEXT_DEFAULTS.count));
    // Sans filtre de ligne, les passages suivants peuvent être d'une autre
    // ligne : chaque rangée porte alors son pictogramme, sans quoi l'usager
    // croirait voir deux passages de la ligne du haut.
    const mixed = shown.some(
      (d) => (d.line_id || d.line_ref) !== (first.line_id || first.line_ref)
    );
    const stale = staleDeparture(data, ctx.now);
    return html`<div class="tile">
      <div class="top">
        ${picto(first)}
        <span class="name">${name}</span>
        ${
          status.key === 'ok'
            ? nothing
            : html`<ha-icon
                class="alert ${status.key}"
                role="img"
                icon=${status.icon}
                title=${status.label}
                aria-label=${status.label}
              ></ha-icon>`
        }
      </div>
      ${notices}
      ${shown.map(
        (d) =>
          html`<div class="nrow">
            ${mixed ? picto(d) : nothing}<span class="dest">${d.destination}</span>${timeCell(
              d,
              ctx.now,
              ctx.timeZone,
              { stale: stale(d) }
            )}
          </div>`
      )}
      ${c.show_leave === false ? nothing : leaveChip(shown, ctx.now, true)}
    </div>`;
  }
}
