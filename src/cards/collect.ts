import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { t, tn } from '../localize';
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
import type { HaFormSchema, HomeAssistant } from '../core/ha-types';
import { parseQuota, parseRequests } from '../core/parse';
import {
  PLATFORM,
  configuredDevices,
  configuredEntities,
  firstStopDevice,
  resolveApi,
} from '../core/resolve';
import { formatClock, otherDay } from '../core/time';
import type {
  CollectInfo,
  IdfCardConfig,
  QuotaData,
  RenderCtx,
  StopView,
  SyncInfo,
} from '../core/types';
import { notice, srOnly } from '../core/ui/parts';

export const TAG = 'idf-mobilite-collect-card';

export interface CollectConfig extends IdfCardConfig {
  /** L'appareil « API PRIM » ; absent, celui de l'entrée des arrêts. */
  api_device_id?: string;
  show_stops?: boolean;
  show_quota?: boolean;
}

/** Les options par défaut : une seule source pour la carte et pour son éditeur. */
export const COLLECT_DEFAULTS = {
  show_stops: true,
  show_quota: true,
} as const satisfies Partial<CollectConfig>;

/** Sous cette part du quota journalier restante, la jauge passe en alerte. */
export const QUOTA_LOW = 0.1;

const numbers = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
/** « 12 345 », à la française. */
const count = (n: number): string => numbers.format(n);

/** « relevé toutes les 2 min », « relevé toutes les 30 s », ou l'absence de relevé périodique. */
export function intervalLabel(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return t('collect.no_interval');
  if (seconds % 60 !== 0 && seconds < 120) return t('collect.interval_s', { n: seconds });
  return t('collect.interval_min', { n: Math.round(seconds / 60) });
}

/**
 * L'âge des données : depuis `last_update` et l'heure du rendu, pour qu'il
 * avance entre deux mises à jour de l'intégration ; sinon `data_age`, figé
 * à la publication. Vide sans l'un ni l'autre.
 */
export function ageLabel(collect: CollectInfo, lastUpdate: string | null, now: number): string {
  const at = lastUpdate ? new Date(lastUpdate).getTime() : Number.NaN;
  const seconds = Number.isFinite(at) ? Math.max(0, (now - at) / 1000) : collect.dataAge;
  if (seconds === null) return '';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return t('collect.age_now');
  if (minutes < 60) return t('collect.age_min', { n: minutes });
  if (minutes < 24 * 60) return t('collect.age_h', { n: Math.floor(minutes / 60) });
  return t('collect.age_d', { n: Math.floor(minutes / (24 * 60)) });
}

/**
 * La ligne de synchronisation : désactivée, permanente, ou jusqu'à une heure
 * (avec le jour si ce n'est pas aujourd'hui). Une fin passée est « expirée »,
 * jamais une heure déjà dépassée. Synchronisation active mais interrogation
 * système coupée (`onDemand`) : l'intégration ne relève qu'à la demande, et
 * la ligne le dit au lieu de « permanente ».
 */
export function syncLabel(sync: SyncInfo, now: number, timeZone: string, onDemand = false): string {
  const key = (k: string): string => `collect.sync.${onDemand ? 'demand_' : ''}${k}`;
  if (sync.mode !== 'timed') return t(sync.mode === 'on' ? key('on') : 'collect.sync.off');
  if (sync.until === null) return t(key('timed'));
  const until = new Date(sync.until);
  if (until.getTime() <= now) return t('collect.sync.expired');
  const time = formatClock(until, timeZone);
  const day = otherDay(until, now, timeZone);
  return day ? t(key('until_day'), { day, time }) : t(key('until'), { time });
}

/** Le libellé d'une raison ; une raison que ces cartes ne connaissent pas reste neutre. */
export function reasonLabel(reason: string): string {
  const path = `collect.reason.${reason}`;
  const label = t(path);
  return label === path ? t('collect.reason_other') : label;
}

/** Le nom d'une famille d'API ; son identifiant si le catalogue ne la connaît pas. */
const apiLabel = (api: string): string => {
  const path = `collect.api.${api}`;
  const label = t(path);
  return label === path ? api : label;
};

/** Le sélecteur de l'appareil « API PRIM » : facultatif, un seul appareil. */
const apiDeviceField: HaFormSchema = {
  name: 'api_device_id',
  selector: { device: { filter: { integration: PLATFORM }, multiple: false } },
};

/**
 * Collecte intelligente et quota PRIM : à quel rythme l'intégration relève
 * chaque arrêt, et ce qu'il reste du quota du jour. Lecture seule, comme les
 * autres cartes : elle ne déclenche aucun relevé.
 */
export class IdfMobiliteCollectCard extends IdfBaseCard<CollectConfig> {
  static override styles = [
    baseStyles,
    css`
      .cs {
        padding: 8px 16px;
        border-top: 1px solid var(--idf-line);
      }
      .cs-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .cs-name {
        margin: 0;
        font-size: 1em;
        font-weight: 700;
      }
      .lvl {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
        font-size: 0.9em;
        flex: none;
      }
      /*
       * Une échelle neutre, pas une alerte : la même teinte d information,
       * pleine (chaud), à moitié pleine (tiède) ou vide (froid) ; un cercle
       * gris pour la pause. Le niveau est toujours écrit à côté.
       */
      .lvl .dot {
        box-sizing: border-box;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        border: 2px solid var(--idf-muted);
        background: transparent;
      }
      .lvl.hot .dot,
      .lvl.warm .dot,
      .lvl.cold .dot {
        border-color: var(--idf-info);
      }
      .lvl.hot .dot {
        background: var(--idf-info);
      }
      .lvl.warm .dot {
        background: linear-gradient(to top, var(--idf-info) 50%, transparent 50%);
      }
      ul.facts {
        list-style: none;
        display: flex;
        flex-wrap: wrap;
        gap: 2px 14px;
        margin: 4px 0 0;
        padding: 0;
        font-size: 0.85em;
        color: var(--idf-muted);
      }
      .facts .stale {
        color: var(--idf-status);
        font-weight: 700;
      }
      .cs-note {
        margin: 4px 0 0;
        font-size: 0.85em;
        color: var(--idf-muted);
      }
      .quota {
        padding: 8px 16px 12px;
        border-top: 1px solid var(--idf-line);
      }
      .sec {
        margin: 0 0 4px;
        font-size: 0.95em;
        font-weight: 800;
      }
      .qr {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        gap: 2px 8px;
        padding: 4px 0;
      }
      .q-name {
        font-weight: 600;
      }
      .q-val {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      /* Le contour dessine la piste : son fond seul se confond avec celui de la carte. */
      .gauge {
        grid-column: 1 / -1;
        border: 1px solid var(--idf-muted);
        border-radius: 4px;
        padding: 1px;
      }
      .gauge svg {
        display: block;
        width: 100%;
        height: 6px;
      }
      .gauge .track {
        fill: var(--idf-sep);
      }
      .gauge .fill {
        fill: var(--idf-ok);
      }
      .gauge.low .fill {
        fill: var(--idf-stop);
      }
      .q-sub {
        grid-column: 1 / -1;
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
        font-size: 0.8em;
        color: var(--idf-muted);
      }
      .q-alert {
        color: var(--idf-status);
        font-weight: 700;
      }
      .requests {
        margin: 6px 0 0;
        font-size: 0.85em;
      }
    `,
  ];

  // Les capteurs de l'appareil « API PRIM » du dernier rendu : le socle ne
  // repeint que pour les capteurs d'arrêt, la carte y ajoute ceux-là.
  private apiIds: string[] = [];

  static getConfigForm(): ConfigForm {
    return configForm(
      [
        deviceField(true),
        apiDeviceField,
        textField('title'),
        grid([
          themeField,
          boolField('show_stops', COLLECT_DEFAULTS.show_stops),
          boolField('show_quota', COLLECT_DEFAULTS.show_quota),
        ]),
      ],
      assertDeviceList
    );
  }

  static getStubConfig(hass?: HomeAssistant): Partial<CollectConfig> {
    const device = firstStopDevice(hass);
    return { device_id: device ? [device] : [], theme: 'light' };
  }

  protected defaults(): Partial<CollectConfig> {
    return { ...COLLECT_DEFAULTS };
  }

  protected override defaultTitle(): string {
    return t('collect.title');
  }

  /** Sans arrêt, l'appareil « API PRIM » choisi suffit : la carte montre alors le quota seul. */
  protected override rendersWithoutStop(config: CollectConfig): boolean {
    return (
      config.show_quota !== false &&
      typeof config.api_device_id === 'string' &&
      config.api_device_id !== ''
    );
  }

  /** En unités de 50 px : l'en-tête, une par arrêt, deux pour le quota. */
  override getCardSize(): number {
    const config = this.config;
    if (!config) return 3;
    const devices = configuredDevices(config);
    const stops = devices.length > 0 ? devices.length : configuredEntities(config).length;
    return 1 + (config.show_stops === false ? 0 : stops) + (config.show_quota === false ? 0 : 2);
  }

  protected override shouldUpdate(
    changed: PropertyValues<this> & Map<PropertyKey, unknown>
  ): boolean {
    if (super.shouldUpdate(changed)) return true;
    const old = changed.get('hass');
    const hass = this.hass;
    return this.apiIds.some((id) => old?.states[id] !== hass?.states[id]);
  }

  protected renderBody(ctx: RenderCtx<CollectConfig>): TemplateResult {
    const showQuota = ctx.config.show_quota !== false;
    const api = showQuota ? resolveApi(ctx.hass, ctx.config) : undefined;
    this.apiIds = api
      ? [...api.quotas.map((q) => q.entityId), api.today ?? '', api.saved ?? ''].filter(Boolean)
      : [];
    return html`${
      ctx.config.show_stops === false ? nothing : ctx.stops.map((s) => this.stopBlock(s, ctx))
    }${showQuota ? this.quotaBlock(api, ctx) : nothing}`;
  }

  private stopBlock(s: StopView, ctx: RenderCtx<CollectConfig>): TemplateResult {
    if (s.status === 'missing') return notice(t('common.stop_missing', { ref: s.name }), 'problem');
    if (!s.data) {
      return ctx.loading && s.pending
        ? notice(`${s.name} : ${t('common.loading')}`)
        : notice(`${s.name} : ${t('common.unavailable')}`, 'problem');
    }
    const c = s.data.collect;
    if (!c) {
      return html`<div class="cs">
        <div class="cs-head"><h3 class="cs-name">${s.name}</h3></div>
        <p class="cs-note">${t('collect.no_collect')}</p>
      </div>`;
    }
    // Interrogation automatique désactivée (niveau « à la demande ») : un
    // choix de l'utilisateur, pas une panne. Une phrase sobre remplace la
    // raison et l'intervalle, qui la répéteraient.
    const manual = c.interest === 'manual';
    // Synchronisation désactivée : une pause voulue, pas une panne. Sa ligne
    // remplace la raison et l'intervalle, et des données qui vieillissent
    // n'y sont pas une alerte.
    const off = c.sync?.mode === 'off';
    const quiet = manual || off;
    // Synchronisation active, interrogation système coupée : « à la demande »,
    // une seule ligne, sans la note « Interrogation automatique désactivée ».
    // L'interrogation système se lit dans `system_polling` (v0.5.4) ; avant,
    // le niveau « manual » la trahit. `polling` seul ne suffit pas : il est
    // faux aussi pour un arrêt simplement en sommeil.
    const onDemand =
      !!c.sync && !off && (s.data.systemPolling === undefined ? manual : !s.data.systemPolling);
    const sync = c.sync ? syncLabel(c.sync, ctx.now, ctx.timeZone, onDemand) : '';
    const age = c.freshness === 'none' ? '' : ageLabel(c, s.data.lastUpdate, ctx.now);
    const fresh = c.freshness ? t(`collect.freshness.${c.freshness}`) : '';
    const next = c.nextPoll ? formatClock(c.nextPoll, ctx.timeZone) : '';
    return html`<div class="cs">
      <div class="cs-head">
        <h3 class="cs-name">${s.name}</h3>
        ${
          c.interest
            ? html`<span class="lvl ${c.interest}"
                ><span class="dot" aria-hidden="true"></span>${srOnly(t('collect.level_sr'))}${t(
                  `collect.level.${c.interest}`
                )}</span
              >`
            : nothing
        }
      </div>
      ${sync ? html`<p class="cs-note sync">${sync}</p>` : nothing}
      ${manual && !onDemand ? html`<p class="cs-note manual">${t('collect.manual')}</p>` : nothing}
      <ul class="facts">
        ${!quiet && c.reason ? html`<li class="reason">${reasonLabel(c.reason)}</li>` : nothing}
        ${quiet ? nothing : html`<li class="interval">${intervalLabel(c.pollInterval)}</li>`}
        ${
          fresh || age
            ? html`<li class="age ${c.freshness === 'stale' && !off ? 'stale' : ''}">
                ${[fresh, age].filter(Boolean).join(', ')}
              </li>`
            : nothing
        }
        ${next ? html`<li class="next">${t('collect.next_poll', { time: next })}</li>` : nothing}
      </ul>
    </div>`;
  }

  private quotaBlock(
    api: ReturnType<typeof resolveApi>,
    ctx: RenderCtx<CollectConfig>
  ): TemplateResult {
    if (!api) return notice(t('collect.api_missing'));
    const states = ctx.hass.states;
    const counts = parseRequests(
      api.today ? states[api.today] : undefined,
      api.saved ? states[api.saved] : undefined
    );
    const requests = [
      counts.today === null ? '' : tn('collect.requests', counts.today, { n: count(counts.today) }),
      counts.savedPercent === null
        ? ''
        : t('collect.saved', { n: count(Math.round(counts.savedPercent)) }),
    ].filter(Boolean);
    return html`<section class="quota">
      <h3 class="sec">${t('collect.quota_title')}</h3>
      ${
        api.quotas.length === 0
          ? html`<p class="cs-note">${t('collect.no_quota')}</p>`
          : api.quotas.map((q) => this.quotaRow(q.api, parseQuota(states[q.entityId]), ctx))
      }
      ${requests.length ? html`<p class="requests">${requests.join(', ')}</p>` : nothing}
    </section>`;
  }

  private quotaRow(api: string, q: QuotaData, ctx: RenderCtx<CollectConfig>): TemplateResult {
    const name = apiLabel(api);
    const blockedAt = q.blockedUntil ? new Date(q.blockedUntil).getTime() : Number.NaN;
    const blocked =
      q.blockedUntil && blockedAt > ctx.now ? formatClock(q.blockedUntil, ctx.timeZone) : '';
    const day = blocked ? otherDay(blockedAt, ctx.now, ctx.timeZone) : '';
    const sub = [
      blocked
        ? html`<span class="q-alert blocked"
            >${
              day
                ? t('collect.blocked_day', { day, time: blocked })
                : t('collect.blocked', { time: blocked })
            }</span
          >`
        : '',
      q.plannedPerDay === null
        ? ''
        : html`<span>${t('collect.planned', { n: count(q.plannedPerDay) })}</span>`,
    ].filter(Boolean);
    const subLine = sub.length ? html`<div class="q-sub">${sub}</div>` : nothing;
    if (q.remaining === null) {
      return html`<div class="qr">
        <span class="q-name">${name}</span><span class="q-val">${t('collect.quota_unknown')}</span>
        ${subLine}
      </div>`;
    }
    const remaining = count(q.remaining);
    const limit = q.limitDay !== null && q.limitDay > 0 ? q.limitDay : null;
    if (limit === null) {
      return html`<div class="qr">
        <span class="q-name">${name}</span
        ><span class="q-val">${t('collect.quota_remaining', { remaining })}</span>
        ${subLine}
      </div>`;
    }
    const low = q.remaining / limit < QUOTA_LOW;
    const now = Math.min(q.remaining, limit);
    // La jauge est un SVG : sa largeur passe par un attribut de géométrie,
    // jamais par un attribut style (seule la couleur de ligne y a droit).
    const width = Math.round((now / limit) * 100);
    const text = t('collect.quota_text', { remaining, limit: count(limit) });
    return html`<div class="qr ${low ? 'low' : ''}">
      <span class="q-name">${name}</span>
      <span class="q-val"
        ><span aria-hidden="true"
          >${t('collect.quota_value', { remaining, limit: count(limit) })}</span
        >${low ? html` <span class="q-alert">${t('collect.quota_low')}</span>` : nothing}</span
      >
      <div
        class="gauge ${low ? 'low' : ''}"
        role="meter"
        aria-label=${t('collect.quota_label', { api: name })}
        aria-valuemin="0"
        aria-valuemax=${limit}
        aria-valuenow=${now}
        aria-valuetext=${text}
      >
        <svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
          <rect class="track" width="100" height="6" rx="3"></rect>
          <rect class="fill" width=${width} height="6" rx="3"></rect>
        </svg>
      </div>
      ${subLine}
    </div>`;
  }
}
