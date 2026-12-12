import {
  LitElement,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { property, state } from 'lit/decorators.js';
import { t } from '../localize';
import { pollingSuspended, showsStale, syncOff } from './departures';
import type { HomeAssistant } from './ha-types';
import { resolveStops } from './resolve';
import { formatClock, otherDay, resolveTimeZone } from './time';
import { stopStatus } from './traffic';
import {
  THEMES,
  type IdfCardConfig,
  type RenderCtx,
  type StopData,
  type StopView,
  type Theme,
} from './types';
import { notice, updateClock } from './ui/parts';
import { baseStyles } from './ui/styles';

/** Période de rafraîchissement du compte à rebours, côté navigateur. */
export const TICK_MS = 15_000;

/** Millisecondes jusqu'au prochain quart de minute (un quart entier si on y est). */
export const msToNextTick = (now: number): number => TICK_MS - (now % TICK_MS);

/** Durée pendant laquelle un capteur indisponible est dit « en chargement ». */
export const LOADING_MS = 60_000;

/** La version du contrat d'attributs que ces cartes connaissent. */
export const CONTRACT_VERSION = 1;
let contractWarned = false;

export interface GridOptions {
  columns: number;
  min_columns: number;
  rows: 'auto' | number;
}

/**
 * Le socle des trois cartes.
 *
 * Une carte dérive de cette classe et ne fournit que ses options par défaut,
 * son titre par défaut et `renderBody`. Le socle se charge du reste :
 * validation de la configuration, résolution des arrêts, thème, horloge,
 * minuterie de 15 s, état déplié des messages, et le filet autour du rendu.
 */
export abstract class IdfBaseCard<C extends IdfCardConfig = IdfCardConfig> extends LitElement {
  static override styles: CSSResultGroup = baseStyles;

  @property({ attribute: false }) hass?: HomeAssistant;
  @state() protected config?: C;
  // Change à chaque tour de la minuterie : sa seule fonction est de forcer un
  // repeint, puisque le compte à rebours dépend de Date.now() et qu'aucune
  // propriété réactive ne change entre deux mises à jour de l'intégration.
  @state() private tick = 0;
  // Les messages dépliés. État d'interface propre à l'instance, jamais une
  // option : une section dépliée écrite dans le YAML le resterait pour tous.
  @state() private expanded: ReadonlySet<string> = new Set();

  private tickTimer: ReturnType<typeof setTimeout> | undefined;
  private resolvedIds: string[] = [];
  // Instant du premier rendu avec `hass` : la première minute, un capteur
  // pas encore chargé est « en chargement », pas « indisponible ».
  private since: number | undefined;
  // Le fuseau ne dépend que de `hass.locale` et `hass.config`, qui ne
  // changent presque jamais : inutile de reconstruire trois `Intl` par rendu.
  private zone: { locale: unknown; config: unknown; value: string } | undefined;

  /** Options par défaut de la carte, fusionnées sous la configuration. */
  protected abstract defaults(): Partial<C>;
  /** Le titre affiché quand `title` est absent ; vide pour aucun. */
  protected defaultTitle(): string {
    return '';
  }
  /** Les arrêts de la carte ; une carte peut demander une autre résolution. */
  protected resolve(hass: HomeAssistant, config: C): StopView[] {
    return resolveStops(hass, config);
  }
  /** Le message affiché quand la configuration ne donne aucun arrêt. */
  protected noStopText(): string {
    return t('common.no_stop');
  }
  /** Vrai si la carte a quelque chose à montrer sans arrêt ; faux par défaut. */
  protected rendersWithoutStop(_config: C): boolean {
    return false;
  }
  /**
   * Le contenu de la carte. Appelé seulement s'il y a au moins un arrêt
   * configuré, sauf si `rendersWithoutStop` le permet.
   */
  protected abstract renderBody(ctx: RenderCtx<C>): TemplateResult;

  private readonly onVisibilityChange = (): void => {
    // Les navigateurs ralentissent les minuteries des onglets masqués : au
    // retour, l'affichage repart de l'heure réelle sans attendre le tour suivant.
    if (document.visibilityState === 'visible') this.tick++;
  };

  // La minuterie vise toujours le prochain quart de minute de l'heure
  // MURALE, recalculé à chaque tour : un intervalle fixe suit une horloge
  // interne du navigateur qui se décale après une mise en veille ou une
  // correction d'heure, et l'horloge d'en-tête retarderait jusqu'à 15 s.
  private readonly schedule = (): void => {
    this.tickTimer = setTimeout(() => {
      this.tick++;
      this.schedule();
    }, msToNextTick(Date.now()));
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.schedule();
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.tick++;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.tickTimer !== undefined) clearTimeout(this.tickTimer);
    this.tickTimer = undefined;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  setConfig(config: C): void {
    if (!config || typeof config !== 'object' || typeof config.type !== 'string') {
      throw new Error(t('common.bad_config'));
    }
    if (config.entities !== undefined && !Array.isArray(config.entities)) {
      throw new Error(t('common.bad_entities'));
    }
    this.config = { ...this.defaults(), ...config };
    this.expanded = new Set();
  }

  getCardSize(): number {
    return 3;
  }

  getGridOptions(): GridOptions {
    return { columns: 12, min_columns: 4, rows: 'auto' };
  }

  /** Le thème retenu : une valeur inconnue retombe sur l'écran en station. */
  protected get theme(): Theme {
    const theme = this.config?.theme;
    return theme !== undefined && THEMES.includes(theme) ? theme : 'dark';
  }

  /**
   * Home Assistant remplace `hass` à chaque évènement de la maison. On ne
   * repeint que si la configuration, la minuterie, l'état déplié, le registre,
   * les préférences de fuseau (`locale`, `config`, lues par
   * `resolveTimeZone`) ou l'état d'un des capteurs résolus a changé.
   */
  protected override shouldUpdate(
    changed: PropertyValues<this> & Map<PropertyKey, unknown>
  ): boolean {
    if (!this.hasUpdated || !changed.has('hass') || changed.size > 1) return true;
    const old = changed.get('hass');
    const hass = this.hass;
    if (!hass || !old) return true;
    if (old.entities !== hass.entities || old.devices !== hass.devices) return true;
    if (old.locale !== hass.locale || old.config !== hass.config) return true;
    return this.resolvedIds.some((id) => old.states[id] !== hass.states[id]);
  }

  private readonly toggle = (key: string): void => {
    const next = new Set(this.expanded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.expanded = next;
  };

  private timeZone(hass: HomeAssistant): string {
    const z = this.zone;
    if (z && z.locale === hass.locale && z.config === hass.config) return z.value;
    const value = resolveTimeZone(hass);
    this.zone = { locale: hass.locale, config: hass.config, value };
    return value;
  }

  /**
   * Les bandeaux d'état d'un arrêt, communs aux cartes : interrogation
   * suspendue (contrat v1, `polling`, seulement si le relevé vieillit), puis horaires non actualisés (un quai
   * en échec, ou un relevé trop ancien). Le texte brut des erreurs n'est
   * jamais affiché. Synchronisation désactivée : ni l'un ni l'autre pour un
   * relevé seulement ancien, `syncNotice` le dit une fois pour la carte.
   */
  protected stateNotices(data: StopData, ctx: RenderCtx<C>): TemplateResult[] {
    const out: TemplateResult[] = [];
    if (pollingSuspended(data, ctx.now)) out.push(notice(t('common.polling_off'), 'state'));
    else if (showsStale(data, ctx.now)) {
      const time = updateClock(data.lastUpdate, ctx.timeZone);
      // Un relevé d'un autre jour porte sa date : « 18:00 » seul passerait pour aujourd'hui.
      const day = time && data.lastUpdate ? otherDay(data.lastUpdate, ctx.now, ctx.timeZone) : '';
      const text = !time
        ? t('common.stale_no_time')
        : day
          ? t('common.stale_day', { day, time })
          : t('common.stale', { time });
      out.push(notice(text, 'state stale'));
    }
    return out;
  }

  /**
   * Le bandeau neutre « Synchronisation désactivée », une seule fois par
   * carte quel que soit le nombre d'arrêts en pause (`sync_mode: off`), avec
   * l'heure du plus ancien relevé de ces arrêts si elle est connue (et son
   * jour si ce n'est pas aujourd'hui). Vide si aucun arrêt n'est en pause.
   */
  protected syncNotice(ctx: RenderCtx<C>): TemplateResult[] {
    const off = ctx.stops.flatMap((s) => (s.data && syncOff(s.data) ? [s.data] : []));
    if (off.length === 0) return [];
    const times = off
      .map((d) => (d.lastUpdate ? new Date(d.lastUpdate).getTime() : Number.NaN))
      .filter(Number.isFinite);
    const oldest = Math.min(...times);
    const time = times.length ? formatClock(oldest, ctx.timeZone) : '';
    const day = time ? otherDay(oldest, ctx.now, ctx.timeZone) : '';
    const text = !time
      ? t('common.sync_off')
      : day
        ? t('common.sync_off_day', { day, time })
        : t('common.sync_off_time', { time });
    return [notice(text, 'state sync-off')];
  }

  /**
   * Ce que la zone d'annonce lit : l'état du trafic de chaque arrêt. Le texte
   * ne change que si un état change, et seul un changement est annoncé ;
   * jamais les horaires, qui changent toutes les minutes.
   */
  private announcement(stops: StopView[], loading: boolean, now: number): string {
    return stops
      .flatMap((s) => {
        if (s.data) return [`${s.name} : ${stopStatus(s.data, now).label}`];
        if (s.status === 'unavailable' && !(loading && s.pending))
          return [`${s.name} : ${t('common.unavailable')}`];
        return [];
      })
      .join('. ');
  }

  protected override render(): TemplateResult | typeof nothing {
    const hass = this.hass;
    const config = this.config;
    if (!config) return nothing;
    if (!hass) {
      // Une carte vide de la hauteur attendue, plutôt qu'une hauteur nulle
      // puis un saut de la grille au premier `hass`.
      return html`<ha-card
        class="theme-${this.theme} skeleton"
        lang="fr"
        style="min-height: ${this.getCardSize() * 50}px"
      ></ha-card>`;
    }
    const now = Date.now();
    this.since ??= now;
    const loading = now - this.since < LOADING_MS;
    const timeZone = this.timeZone(hass);

    let body: TemplateResult;
    let live = '';
    try {
      const stops: StopView[] = this.resolve(hass, config);
      this.resolvedIds = stops.flatMap((s) => (s.entityId ? [s.entityId] : []));
      if (!contractWarned && stops.some((s) => (s.data?.contractVersion ?? 0) > CONTRACT_VERSION)) {
        contractWarned = true;
        console.warn(
          `[idf-mobilite-cards] l'intégration publie un contrat d'attributs plus récent que v${CONTRACT_VERSION} : mettez les cartes à jour.`
        );
      }
      live = this.announcement(stops, loading, now);
      body =
        stops.length === 0 && !this.rendersWithoutStop(config)
          ? notice(this.noStopText())
          : this.renderBody({
              hass,
              config,
              now,
              timeZone,
              loading,
              stops,
              isOpen: (key) => this.expanded.has(key),
              toggle: this.toggle,
            });
    } catch (error) {
      // Lit laisse la racine d'ombre VIDE quand render() lève, et Home
      // Assistant rappelle le rendu à chaque évènement : une carte fautive
      // disparaîtrait sans un mot. Le filet affiche un message et garde la
      // trace en console.
      console.error(`[${this.localName}] le rendu a levé`, error);
      // Les capteurs d'un rendu qui a échoué ne sont plus ceux de la carte.
      this.resolvedIds = [];
      body = notice(t('common.render_error'), 'problem');
    }

    const title = typeof config.title === 'string' ? config.title : this.defaultTitle();
    const clock = config.show_clock === true ? formatClock(now, timeZone) : '';
    // `lang` : le catalogue est en français ; sans lui, une interface
    // anglaise ferait lire « Trafic perturbé » avec la phonétique anglaise.
    return html`<ha-card class="theme-${this.theme}" lang="fr">
      ${
        title || clock
          ? html`<div class="header">
              ${title ? html`<h2 class="title">${title}</h2>` : html`<span></span>`}
              ${clock ? html`<span class="clock-now">${clock}</span>` : nothing}
            </div>`
          : nothing
      }
      ${body}
      <div class="sr-only" aria-live="polite">${live}</div>
    </ha-card>`;
  }
}
