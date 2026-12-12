import { css, html, nothing, type TemplateResult } from 'lit';
import { t } from '../localize';
import { baseStyles } from '../core/ui/styles';
import { IdfBaseCard, type GridOptions } from '../core/base-card';
import { clampInt, filterDepartures, upcoming } from '../core/departures';
import {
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
import { trafficStatus } from '../core/traffic';
import type { IdfCardConfig, RenderCtx } from '../core/types';
import { notice, picto, timeCell } from '../core/ui/parts';

export const TAG = 'idf-mobilite-next-card';

export interface NextConfig extends IdfCardConfig {
  name?: string;
  line?: string | number;
  destination?: string;
  count?: number;
}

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
      .alert.info {
        color: var(--idf-info);
      }
      .nrow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 4px 0;
      }
      .nrow + .nrow {
        border-top: 1px solid var(--idf-line);
      }
      .dest {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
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
        grid([textField('line'), textField('destination'), themeField, numberField('count', 1, 4)]),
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
    return { device_id: firstStopDevice(hass) ?? '', count: 2, theme: 'dark' };
  }

  protected defaults(): Partial<NextConfig> {
    return { count: 2 };
  }

  override getCardSize(): number {
    return 2;
  }

  override getGridOptions(): GridOptions {
    return { columns: 6, min_columns: 3, rows: 'auto' };
  }

  protected renderBody(ctx: RenderCtx<NextConfig>): TemplateResult {
    // La tuile ne suit qu'un arrêt : le premier configuré.
    const stop = ctx.stops[0];
    const c = ctx.config;
    const name = typeof c.name === 'string' && c.name ? c.name : (stop?.name ?? '');
    if (!stop || stop.status === 'missing') {
      return notice(t('common.stop_missing', { ref: stop?.ref ?? '' }), 'problem');
    }
    if (!stop.data) {
      return html`<div class="tile">
        <div class="top"><span class="name">${name}</span></div>
        ${notice(t('common.unavailable'))}
      </div>`;
    }
    // Comme le capteur de l'intégration, la tuile saute les passages
    // supprimés : son premier passage doit être un départ qu'on peut prendre.
    // Elle saute aussi les passages partis, manqués ou non desservis.
    const deps = filterDepartures(
      upcoming(stop.data.departures, ctx.now).filter(isRunning),
      c.line,
      c.destination
    );
    const first = deps[0];
    if (!first) {
      return html`<div class="tile">
        <div class="top"><span class="name">${name}</span></div>
        ${notice(t('next.no_departure'))}
      </div>`;
    }
    const status = trafficStatus(stop.data.messages.filter((m) => m.lines.includes(first.line_id)));
    return html`<div class="tile">
      <div class="top">
        ${picto(first)}
        <span class="name">${name}</span>
        ${
          status.key === 'ok'
            ? nothing
            : html`<ha-icon
                class="alert ${status.key}"
                icon=${status.icon}
                title=${status.label}
                aria-label=${status.label}
              ></ha-icon>`
        }
      </div>
      ${deps
        .slice(0, clampInt(c.count, 1, 4, 2))
        .map(
          (d) =>
            html`<div class="nrow">
              <span class="dest">${d.destination}</span>${timeCell(d, ctx.now, ctx.timeZone)}
            </div>`
        )}
    </div>`;
  }
}
