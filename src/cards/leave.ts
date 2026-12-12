import { css, html, nothing, type TemplateResult } from 'lit';
import { t } from '../localize';
import { baseStyles } from '../core/ui/styles';
import { IdfBaseCard, type GridOptions } from '../core/base-card';
import {
  clampInt,
  paused,
  pollingSuspended,
  showsStale,
  staleDeparture,
  syncOff,
  trafficUnverified,
  upcoming,
} from '../core/departures';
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
import { formatClock, isRunning, leaveLabel } from '../core/time';
import { lineStatus } from '../core/traffic';
import type { Departure, IdfCardConfig, RenderCtx, StopData, WalkInfo } from '../core/types';
import { notice, picto, srOnly, timeCell } from '../core/ui/parts';

export const TAG = 'idf-mobilite-leave-card';

export interface LeaveConfig extends IdfCardConfig {
  count?: number;
}

/** Les options par défaut : une seule source pour la carte et pour son éditeur. */
export const LEAVE_DEFAULTS = { count: 2 } as const satisfies Partial<LeaveConfig>;

/** Le seuil d'alerte, en minutes, quand l'intégration ne publie pas `walk.warn_before`. */
export const WARN_BEFORE = 5;

/**
 * Vrai si l'heure de départ conseillée (`leave_at`, contrat v1) est lisible
 * et pas encore passée : au plus tôt le début de la minute courante.
 * L'intégration l'arrondit à la minute inférieure ; pendant toute cette
 * minute, la carte dit « Partez maintenant », puis passe au passage suivant.
 */
export function reachable(dep: Departure, now: number): dep is Departure & { leave_at: string } {
  if (dep.leave_at === null) return false;
  const at = new Date(dep.leave_at).getTime();
  return at >= now - (now % 60_000);
}

/**
 * Les passages qu'on peut encore attraper à pied : qui roulent, pas
 * dépassés, et dont l'heure de départ conseillée n'est pas passée.
 */
function catchable(data: StopData, now: number): (Departure & { leave_at: string })[] {
  return upcoming(data.departures, now).filter(
    (d): d is Departure & { leave_at: string } => isRunning(d) && reachable(d, now)
  );
}

/** L'état du trafic de la ligne du passage visé. */
function targetStatus(data: StopData, target: Departure, now: number) {
  const line = data.lines.find((l) => l.line_id !== '' && l.line_id === target.line_id) ?? target;
  return lineStatus(
    line,
    data.messages,
    data.departures,
    data.errors,
    now,
    trafficUnverified(data, now)
  );
}

/** « 8 min à pied (580 m) », « 8 min à pied », ou vide sans les minutes. */
function walkText(walk: WalkInfo | null): string {
  const minutes = walk?.minutes;
  if (minutes === null || minutes === undefined) return '';
  const distance = walk?.distance_m;
  return distance === null || distance === undefined
    ? t('common.walk', { n: minutes })
    : t('common.walk_distance', { n: minutes, m: Math.round(distance) });
}

/**
 * « Partir maintenant » : quand quitter la maison pour attraper le prochain
 * passage qu'on peut encore prendre à pied, d'après l'heure de départ
 * conseillée que publie l'intégration (contrat v1, `leave_at`).
 */
export class IdfMobiliteLeaveCard extends IdfBaseCard<LeaveConfig> {
  static override styles = [
    baseStyles,
    css`
      .lv {
        padding: 12px 14px;
      }
      .lv-head {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 0 8px;
        margin-bottom: 6px;
      }
      .lv-name {
        font-weight: 700;
      }
      .lv-walk {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 0.85em;
        color: var(--idf-muted);
      }
      .lv-walk ha-icon {
        --mdc-icon-size: 16px;
      }
      .target {
        padding: 6px 0 8px 10px;
        border-left: 4px solid var(--idf-line);
      }
      .target.urgent {
        border-left-color: var(--idf-warn);
      }
      /* Grand texte gras : le seuil WCAG est 3:1 (testé dans styles.test.ts). */
      .count {
        font-size: 1.7em;
        font-weight: 900;
        line-height: 1.15;
        color: var(--idf-time);
      }
      .target.urgent .count {
        color: var(--idf-warn);
      }
      @media (prefers-reduced-motion: no-preference) {
        .target.urgent .count {
          animation: pulse 1.2s ease-in-out 4;
        }
      }
      /*
       * L alerte ne tient pas à la seule couleur : une icône et un texte
       * visibles, fixes, lisibles même quand les animations sont réduites.
       */
      .lv-alert {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 2px;
        font-weight: 800;
      }
      .lv-alert ha-icon {
        --mdc-icon-size: 20px;
        color: var(--idf-warn);
      }
      .advised {
        font-weight: 700;
        margin-top: 2px;
      }
      /*
       * Relevé non actualisé : comme un horaire théorique du tableau, en
       * couleur du texte et en italique, sans opacité (le contraste tient).
       */
      .count.theoretical,
      .advised.theoretical,
      .following .at.theoretical {
        color: var(--idf-fg);
        font-style: italic;
      }
      .trip,
      .following li {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .trip {
        margin-top: 8px;
      }
      .dest {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
      }
      .plat {
        font-size: 0.85em;
        font-weight: 700;
        white-space: nowrap;
      }
      .lstatus {
        margin: 8px 0 0;
        padding: 6px 10px;
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
      }
      .lstatus ha-icon {
        --mdc-icon-size: 20px;
        color: var(--bc);
      }
      ul.following {
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
      }
      .following li {
        padding: 6px 0;
        border-top: 1px solid var(--idf-line);
      }
      /* Plus petits par leurs dimensions : une mise à l échelle laissait leur place d origine. */
      .following .mp,
      .following .lp {
        height: 22px;
        min-width: 22px;
        font-size: 13px;
      }
      .following .mp.rer {
        font-size: 9px;
      }
      .following .mp.icon ha-icon {
        --mdc-icon-size: 16px;
      }
      .following .lp.metro:not(.long) {
        width: 22px;
      }
      .following .lp.bus {
        min-width: 34px;
      }
      .following .lp.tram {
        border-top-width: 3px;
        border-bottom-width: 3px;
      }
      .following .at {
        font-weight: 700;
      }
      .trip .tc,
      .following .at {
        flex: none;
        white-space: nowrap;
      }
      .lv .empty {
        border: 0;
        padding: 6px 0;
      }
      /*
       * Carte étroite (une colonne de téléphone, ou moins) : la destination
       * passe sur deux lignes, la voie sur sa propre ligne, l horaire reste entier.
       */
      @container (max-width: 300px) {
        .trip,
        .following li {
          flex-wrap: wrap;
          gap: 4px 8px;
        }
        .dest {
          white-space: normal;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
        }
        .plat {
          order: 1;
          flex-basis: 100%;
        }
      }
    `,
  ];

  static getConfigForm(): ConfigForm {
    const form = configForm(
      [
        deviceField(false),
        textField('title'),
        grid([themeField, numberField('count', 0, 4, LEAVE_DEFAULTS.count)]),
      ],
      (config) => {
        // Comme la tuile : le sélecteur à appareil unique ne sait pas afficher
        // une liste. L'éditeur passe en YAML ; la carte suit le premier appareil.
        if (Array.isArray(config.device_id)) throw new Error(t('leave_card.device_list'));
      }
    );
    // « Passages affichés » est le libellé de la tuile : ici, ce sont les
    // passages qui suivent le départ visé.
    return {
      ...form,
      computeLabel: (s) =>
        s.name === 'count' ? t('editor.count_following') : form.computeLabel(s),
    };
  }

  /** Une liste d'appareils est ramenée à son premier élément : la carte ne suit qu'un arrêt. */
  override setConfig(config: LeaveConfig): void {
    super.setConfig(
      Array.isArray(config?.device_id)
        ? { ...config, device_id: configuredDevices(config)[0] ?? '' }
        : config
    );
  }

  static getStubConfig(hass?: HomeAssistant): Partial<LeaveConfig> {
    return { device_id: firstStopDevice(hass) ?? '', count: LEAVE_DEFAULTS.count, theme: 'dark' };
  }

  protected defaults(): Partial<LeaveConfig> {
    return { ...LEAVE_DEFAULTS };
  }

  /**
   * En unités de 50 px : le nom de l'arrêt, le titre s'il y en a un, le
   * départ visé (deux), les passages suivants, et un par bandeau
   * (synchronisation, état de l'arrêt, état de la ligne). Calculé depuis
   * `hass` et la configuration, sans état écrit pendant le rendu.
   */
  override getCardSize(): number {
    const config = this.config;
    if (!config) return 3;
    const title = typeof config.title === 'string' && config.title !== '' ? 1 : 0;
    let following = clampInt(config.count, 0, 4, LEAVE_DEFAULTS.count);
    let banners = 0;
    const data = this.hass ? this.resolve(this.hass, config)[0]?.data : undefined;
    if (data) {
      const now = Date.now();
      const deps = catchable(data, now);
      following = Math.min(following, Math.max(0, deps.length - 1));
      const target = deps[0];
      banners =
        (syncOff(data) ? 1 : 0) +
        (pollingSuspended(data, now) || showsStale(data, now) ? 1 : 0) +
        (target && targetStatus(data, target, now).key !== 'ok' ? 1 : 0);
    }
    return 1 + title + 2 + Math.ceil(following * 0.8) + banners;
  }

  override getGridOptions(): GridOptions {
    return { columns: 6, min_columns: 4, rows: 'auto' };
  }

  protected renderBody(ctx: RenderCtx<LeaveConfig>): TemplateResult {
    // Un seul arrêt suivi : le premier configuré. Le socle ne l'appelle
    // qu'avec au moins un arrêt.
    const stop = ctx.stops[0]!;
    if (stop.status === 'missing') {
      return notice(t('common.stop_missing', { ref: stop.name }), 'problem');
    }
    const data = stop.data;
    const walk = walkText(data?.walk ?? null);
    const head = html`<div class="lv-head">
      <span class="lv-name">${stop.name}</span>
      ${
        walk
          ? html`<span class="lv-walk"
              ><ha-icon icon="mdi:walk" aria-hidden="true"></ha-icon><span>${walk}</span></span
            >`
          : nothing
      }
    </div>`;
    if (!data) {
      return html`<div class="lv">
        ${head}${notice(ctx.loading && stop.pending ? t('common.loading') : t('common.unavailable'))}
      </div>`;
    }
    const notices = [...this.syncNotice(ctx), ...this.stateNotices(data, ctx)];
    // Marche publiée sans minutes utilisables : l'intégration n'a pas su la
    // calculer. Ce n'est pas une erreur de configuration, et les heures
    // conseillées publiées (`leave_at`) servent encore.
    const walkUnknown = data.walk !== null && data.walk.minutes === null;
    const walkNote = walkUnknown ? notice(t('leave_card.walk_unknown')) : nothing;
    // Intégration v0.1, ou trajet à pied désactivé : rien à décompter. Ce
    // n'est pas une erreur, la carte dit seulement ce qui manque.
    if ((data.walk === null || walkUnknown) && data.departures.every((d) => d.leave_at === null)) {
      const missing = walkUnknown ? walkNote : notice(t('leave_card.no_walk'));
      return html`<div class="lv">${head}${notices}${missing}</div>`;
    }
    const deps = catchable(data, ctx.now);
    const target = deps[0];
    if (!target) {
      return html`<div class="lv">
        ${head}${notices}${walkNote}${paused(data, ctx.now) ? nothing : notice(t('leave_card.none'))}
      </div>`;
    }
    // Décompté dans le navigateur, minutes arrondies vers le haut comme
    // l'intégration (walk.py) et la tuile : « Partez maintenant » une fois
    // l'heure conseillée atteinte, l'alerte dès ceil(minutes) <= warn_before.
    const leave = leaveLabel(target, ctx.now);
    const n = leave?.kind === 'in' ? leave.minutes : 0;
    const stale = staleDeparture(data, ctx.now);
    // Un horaire non actualisé (même règle que `timeCell`) n'est pas une
    // alerte : le passage a pu changer depuis le dernier relevé.
    const old = stale(target);
    const urgent = !old && n <= (data.walk?.warn_before ?? WARN_BEFORE);
    const status = targetStatus(data, target, ctx.now);
    const staleHint = srOnly(`, ${t('common.stale_time')}`);
    const following = deps.slice(1, 1 + clampInt(ctx.config.count, 0, 4, LEAVE_DEFAULTS.count));
    return html`<div class="lv">
      ${head}${notices}${walkNote}
      <div class="target ${urgent ? 'urgent' : ''} ${old ? 'stale' : ''}">
        <div class="count ${old ? 'theoretical' : ''}">
          ${n > 0 ? t('leave.in', { n }) : t('leave.now')}${old ? staleHint : nothing}
        </div>
        ${
          urgent
            ? html`<div class="lv-alert">
                <ha-icon icon="mdi:alert-circle" aria-hidden="true"></ha-icon
                ><span>${t('leave_card.alert')}</span>
              </div>`
            : nothing
        }
        <div class="advised ${old ? 'theoretical' : ''}">
          ${t('leave_card.advised', { time: formatClock(target.leave_at, ctx.timeZone) })}
        </div>
        <div class="trip">
          ${picto(target)}<span class="dest">${target.destination}</span>${
            target.platform
              ? html`<span class="plat">${t('common.platform')} ${target.platform}</span>`
              : nothing
          }${timeCell(target, ctx.now, ctx.timeZone, { stale: stale(target) })}
        </div>
      </div>
      ${
        status.key === 'ok'
          ? nothing
          : html`<div class="banner lstatus ${status.key === 'unknown' ? 'info' : status.key}">
              <ha-icon icon=${status.icon} aria-hidden="true"></ha-icon><span>${status.label}</span>
            </div>`
      }
      ${
        following.length > 0
          ? html`<ul class="following">
              ${following.map(
                (d) =>
                  html`<li>
                    ${picto(d)}<span class="dest">${d.destination}</span
                    ><span class="at ${stale(d) ? 'theoretical' : ''}"
                      >${t('leave_card.row', { time: formatClock(d.leave_at, ctx.timeZone) })}${
                        stale(d) ? staleHint : nothing
                      }</span
                    >
                  </li>`
              )}
            </ul>`
          : nothing
      }
    </div>`;
  }
}
