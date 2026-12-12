import { html, nothing, type TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { t } from '../../localize';
import { DEFAULT_LINE_COLOR, lineTextColor, safeColor } from '../color';
import { NETWORK_PREFIX } from '../departures';
import { delayOf, formatClock, leaveLabel, timeLabel } from '../time';
import { severityClass } from '../traffic';
import type { Departure, LineInfo, TrafficMessage } from '../types';

/**
 * Les briques visuelles partagées par les trois cartes, dans l'idiome de la
 * signalétique Île-de-France Mobilités. Tout le texte passe par
 * l'interpolation de Lit, qui l'échappe : aucune brique ne fabrique de HTML
 * à partir d'une chaîne.
 */

const isRer = (line: LineInfo): boolean =>
  line.network.toUpperCase().includes('RER') || /^rer\b/i.test(line.line_label);

interface Mode {
  cls: string;
  label: string;
  letters?: string;
  icon?: string;
}

/**
 * Le mode d'une ligne : classe, libellé lu par un lecteur d'écran, et lettres
 * ou icône du pictogramme. Une seule table pour les deux usages : un mode
 * corrigé d'un seul côté donnerait un pictogramme et un libellé contradictoires.
 */
export function modeOf(line: LineInfo): Mode {
  const mode = line.mode;
  if (mode === 'metro') return { cls: 'metro', label: t('mode.metro'), letters: 'M' };
  if (mode === 'tram') return { cls: 'tram', label: t('mode.tram'), letters: 'T' };
  if (mode === 'rail' && isRer(line)) return { cls: 'rer', label: t('mode.rer'), letters: 'RER' };
  if (mode === 'rail') return { cls: 'icon', label: t('mode.rail'), icon: 'mdi:train' };
  if (mode === 'cableway' || mode === 'funicular') {
    return { cls: 'icon', label: t('mode.cable'), icon: 'mdi:gondola' };
  }
  return { cls: 'icon', label: t('mode.bus'), icon: 'mdi:bus' };
}

/** Pictogramme de mode : carré (rond pour le métro), dont les couleurs suivent le thème. */
export function modePicto(line: LineInfo): TemplateResult {
  const m = modeOf(line);
  return m.icon
    ? html`<span class="mp icon" title=${m.label} aria-hidden="true"
        ><ha-icon icon=${m.icon}></ha-icon
      ></span>`
    : html`<span class="mp ${m.cls}" title=${m.label} aria-hidden="true">${m.letters}</span>`;
}

/** La forme de l'indice de ligne selon le mode. */
export function lineShape(mode: string): 'metro' | 'tram' | 'rail' | 'bus' {
  return mode === 'metro' || mode === 'tram' || mode === 'rail' ? mode : 'bus';
}

/**
 * L'indice affiché : « RER C » devient « C », « Transilien L » devient « L »
 * (la signalétique n'écrit que la lettre dans le cartouche), l'indice
 * manquant devient « ? ».
 */
export function lineText(line: LineInfo): string {
  return (line.line_label || line.line_name || '?').replace(NETWORK_PREFIX, '');
}

/**
 * Indice de ligne : rond (métro), carré arrondi (RER, train), blanc à barres
 * de couleur en haut et en bas (tram), rectangle (bus). Masqué aux lecteurs
 * d'écran : l'appelant dit le nom de la ligne (`lineName`), sans quoi
 * l'indice serait lu deux fois.
 */
export function linePicto(line: LineInfo): TemplateResult {
  const label = lineText(line);
  const shape = lineShape(line.mode);
  const background = safeColor(line.color, DEFAULT_LINE_COLOR);
  const style = styleMap({
    '--lc': background,
    '--lt': lineTextColor(line.text_color, background),
  });
  return html`<span
    class="lp ${shape} ${label.length > 3 ? 'long' : ''}"
    style=${style}
    aria-hidden="true"
    >${label}</span
  >`;
}

/** Le nom lu d'une ligne : « Métro ligne 14 ». */
export const lineName = (line: LineInfo): string =>
  `${modeOf(line).label} ${t('mode.line', { label: lineText(line) })}`;

/** Pictogramme de mode suivi de l'indice de ligne, lus ensemble par un lecteur d'écran. */
export function picto(line: LineInfo): TemplateResult {
  return html`<span class="picto" role="img" aria-label=${lineName(line)}
    >${modePicto(line)}${linePicto(line)}</span
  >`;
}

/** Un texte réservé aux lecteurs d'écran. */
export const srOnly = (text: string): TemplateResult => html`<span class="sr-only">${text}</span>`;

/**
 * La colonne « temps » d'un passage, avec la pastille de retard éventuelle.
 *
 * Ce que l'apparence seule dit (italique d'un horaire théorique, « + 3 »,
 * tiret d'un horaire inconnu) est doublé d'un texte pour les lecteurs
 * d'écran : un `title` n'est pas lu en navigation normale. `stale` : le
 * quai n'a pas répondu, l'horaire vient d'un relevé précédent ; il s'affiche
 * comme un horaire théorique. `late` : trop juste pour l'attraper à pied
 * (contrat v1, `leave_at`), l'horaire est atténué et la raison est lue.
 */
export function timeCell(
  dep: Departure,
  now: number,
  timeZone: string,
  { stale = false, late = false }: { stale?: boolean; late?: boolean } = {}
): TemplateResult {
  const label = timeLabel(dep, now, timeZone);
  const theoretical = label.theoretical || (stale && label.kind !== 'status');
  const delay =
    label.kind === 'minutes' || label.kind === 'clock' ? delayOf(dep, timeZone) : undefined;
  const classes = ['time', label.kind];
  if (theoretical) classes.push('theoretical');
  if (label.blink) classes.push('blink');
  const hint = stale ? t('common.stale_time') : t('common.theoretical');
  return html`<span class="tc ${late ? 'late' : ''}"
    ><span class=${classes.join(' ')} title=${theoretical ? hint : nothing}
      ><span aria-hidden=${label.kind === 'unknown' ? 'true' : nothing}>${label.text}</span>${
        label.unit ? html`<small>${label.unit}</small>` : nothing
      }</span
    >${label.kind === 'unknown' ? srOnly(t('common.unknown_time')) : nothing}${
      theoretical ? srOnly(`, ${hint}`) : nothing
    }${late ? srOnly(`, ${t('leave.late')}`) : nothing}${
      delay
        ? html`<span
              class="delay"
              aria-hidden="true"
              title=${t('common.planned_at', { time: delay.planned })}
              >+${delay.minutes}</span
            >${srOnly(`, ${t('common.delay', { n: delay.minutes, time: delay.planned })}`)}`
        : nothing
    }</span
  >`;
}

/** Au-delà, la liste dépliée s'arrête et propose d'afficher la suite. */
export const MESSAGE_LIMIT = 5;

/**
 * La liste dépliée des messages trafic. Le texte garde ses retours à la ligne
 * par CSS. Avec `more`, la liste s'arrête à `MESSAGE_LIMIT` messages et un
 * bouton déplie le reste : un arrêt peut en porter des centaines. Le bouton
 * reste à sa place une fois la liste dépliée, pour la replier : le focus ne
 * se perd pas. La sévérité de chaque message est lue en tête, la couleur de
 * sa bordure ne la dit qu'aux voyants.
 */
export function messageList(
  messages: readonly TrafficMessage[],
  more?: { open: boolean; toggle: () => void }
): TemplateResult {
  const long = more !== undefined && messages.length > MESSAGE_LIMIT;
  const shown = long && !more.open ? messages.slice(0, MESSAGE_LIMIT) : messages;
  return html`<ul class="messages">
      ${shown.map(
        (m) =>
          html`<li class=${severityClass(m.severity)}>
            ${srOnly(
              `${t(m.severity === 'perturbation' ? 'severity.perturbation' : 'severity.information')} : `
            )}${
              m.category === 'equipment'
                ? html`<ha-icon
                    class="msg-icon"
                    icon="mdi:elevator-passenger-off"
                    aria-hidden="true"
                  ></ha-icon>`
                : nothing
            }${m.scope === 'stop' || m.scope === 'network' ? html`<span class="scope">${t(`scope.${m.scope}`)}</span>` : nothing}
            ${m.title ? html`<div class="msg-title">${m.title}</div>` : nothing}
            <div class="msg-text">${m.text}</div>
          </li>`
      )}
    </ul>
    ${
      long
        ? html`<button
            class="more"
            aria-expanded=${more.open ? 'true' : 'false'}
            @click=${more.toggle}
          >
            ${
              more.open
                ? t('common.show_less')
                : t('common.show_more', { n: messages.length - MESSAGE_LIMIT })
            }
          </button>`
        : nothing
    }`;
}

/** Un message d'état (vide, indisponible, introuvable). */
export const notice = (text: string, extra = ''): TemplateResult =>
  html`<div class="empty ${extra}">${text}</div>`;

/** L'heure d'un relevé, pour les bandeaux d'état ; vide si illisible. */
export const updateClock = (iso: string | null, timeZone: string): string =>
  iso ? formatClock(iso, timeZone) : '';

/**
 * La pastille « Partir dans » du premier passage d'une liste qu'on peut encore
 * attraper à pied (contrat v1, `leave_at`), ou rien.
 */
export function leaveChip(
  departures: readonly Departure[],
  now: number,
  long: boolean
): TemplateResult | typeof nothing {
  for (const d of departures) {
    const leave = leaveLabel(d, now);
    if (!leave || leave.kind === 'late') continue;
    const phrase = leave.kind === 'now' ? t('leave.now') : t('leave.in', { n: leave.minutes });
    return html`<span class="leave ${leave.kind}" title=${phrase}
      ><ha-icon icon="mdi:walk" aria-hidden="true"></ha-icon>${
        long
          ? html`<span>${phrase}</span>`
          : html`<span aria-hidden="true"
                >${leave.kind === 'now' ? t('leave.chip_now') : t('leave.chip', { n: leave.minutes })}</span
              >${srOnly(phrase)}`
      }</span
    >`;
  }
  return nothing;
}
