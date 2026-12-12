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
import type { HomeAssistant } from './ha-types';
import { resolveStops } from './resolve';
import { formatClock, resolveTimeZone } from './time';
import { THEMES, type IdfCardConfig, type RenderCtx, type StopView, type Theme } from './types';
import { notice } from './ui/parts';
import { baseStyles } from './ui/styles';

/** Période de rafraîchissement du compte à rebours, côté navigateur. */
export const TICK_MS = 15_000;

/** Millisecondes jusqu'au prochain changement de minute (une minute pile si on y est). */
export const msToNextMinute = (now: number): number => 60_000 - (now % 60_000);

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

  private alignTimer: ReturnType<typeof setTimeout> | undefined;
  private tickTimer: ReturnType<typeof setInterval> | undefined;
  private resolvedIds: string[] = [];

  /** Options par défaut de la carte, fusionnées sous la configuration. */
  protected abstract defaults(): Partial<C>;
  /** Le titre affiché quand `title` est absent ; vide pour aucun. */
  protected defaultTitle(): string {
    return '';
  }
  /** Le contenu de la carte. Appelé seulement s'il y a au moins un arrêt configuré. */
  protected abstract renderBody(ctx: RenderCtx<C>): TemplateResult;

  private readonly onVisibilityChange = (): void => {
    // Les navigateurs ralentissent les minuteries des onglets masqués : au
    // retour, l'affichage repart de l'heure réelle sans attendre le tour suivant.
    if (document.visibilityState === 'visible') this.tick++;
  };

  override connectedCallback(): void {
    super.connectedCallback();
    // La minuterie est calée sur le changement de minute : posée au hasard,
    // l'horloge d'en-tête et les comptes à rebours retarderaient jusqu'à
    // 15 s. Un premier délai mène à la minute suivante, puis l'intervalle
    // tombe à :00, :15, :30 et :45.
    this.alignTimer = setTimeout(() => {
      this.alignTimer = undefined;
      this.tick++;
      this.tickTimer = setInterval(() => {
        this.tick++;
      }, TICK_MS);
    }, msToNextMinute(Date.now()));
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.tick++;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.alignTimer !== undefined) clearTimeout(this.alignTimer);
    if (this.tickTimer !== undefined) clearInterval(this.tickTimer);
    this.alignTimer = undefined;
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
    const before = old;
    if (before.entities !== hass.entities || before.devices !== hass.devices) return true;
    if (before.locale !== hass.locale || before.config !== hass.config) return true;
    return this.resolvedIds.some((id) => before.states[id] !== hass.states[id]);
  }

  private readonly toggle = (key: string): void => {
    const next = new Set(this.expanded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.expanded = next;
  };

  protected override render(): TemplateResult | typeof nothing {
    const hass = this.hass;
    const config = this.config;
    if (!hass || !config) return nothing;
    const timeZone = resolveTimeZone(hass);
    const now = Date.now();

    let body: TemplateResult;
    try {
      const stops: StopView[] = resolveStops(hass, config);
      this.resolvedIds = stops.flatMap((s) => (s.entityId ? [s.entityId] : []));
      body =
        stops.length === 0
          ? notice(t('common.no_stop'))
          : this.renderBody({
              hass,
              config,
              now,
              timeZone,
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
      body = notice(t('common.render_error'), 'problem');
    }

    const title = typeof config.title === 'string' ? config.title : this.defaultTitle();
    const clock = config.show_clock === true ? formatClock(now, timeZone) : '';
    return html`<ha-card class="theme-${this.theme}">
      ${
        title || clock
          ? html`<div class="header">
              <h2 class="title">${title}</h2>
              ${clock ? html`<span class="clock-now">${clock}</span>` : nothing}
            </div>`
          : nothing
      }
      ${body}
    </ha-card>`;
  }
}
