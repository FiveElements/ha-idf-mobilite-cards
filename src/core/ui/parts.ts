import { html, nothing, type TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { t } from '../../localize';
import { DEFAULT_LINE_COLOR, DEFAULT_LINE_TEXT, safeColor } from '../color';
import { delayOf, timeLabel } from '../time';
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

/** Pictogramme de mode : carré bleu nuit (rond pour le métro). */
export function modePicto(line: LineInfo): TemplateResult {
  const mode = line.mode;
  if (mode === 'metro') return modeBox('metro', t('mode.metro'), 'M');
  if (mode === 'tram') return modeBox('tram', t('mode.tram'), 'T');
  if (mode === 'rail' && isRer(line)) return modeBox('rer', t('mode.rer'), 'RER');
  if (mode === 'rail') return modeIcon(t('mode.rail'), 'mdi:train');
  if (mode === 'cableway' || mode === 'funicular') return modeIcon(t('mode.cable'), 'mdi:gondola');
  return modeIcon(t('mode.bus'), 'mdi:bus');
}

const modeBox = (cls: string, label: string, letters: string): TemplateResult =>
  html`<span class="mp ${cls}" title=${label} aria-hidden="true">${letters}</span>`;

const modeIcon = (label: string, icon: string): TemplateResult =>
  html`<span class="mp icon" title=${label} aria-hidden="true"
    ><ha-icon icon=${icon}></ha-icon
  ></span>`;

/** La forme de l'indice de ligne selon le mode. */
export function lineShape(mode: string): 'metro' | 'tram' | 'rail' | 'bus' {
  return mode === 'metro' || mode === 'tram' || mode === 'rail' ? mode : 'bus';
}

/** L'indice affiché : « RER C » devient « C », l'indice manquant devient « ? ». */
export function lineText(line: LineInfo): string {
  return (line.line_label || line.line_name || '?').replace(/^RER\s+/i, '');
}

/**
 * Indice de ligne : rond (métro), carré arrondi (RER, train), blanc à barres
 * de couleur en haut et en bas (tram), rectangle (bus).
 */
export function linePicto(line: LineInfo): TemplateResult {
  const label = lineText(line);
  const shape = lineShape(line.mode);
  const style = styleMap({
    '--lc': safeColor(line.color, DEFAULT_LINE_COLOR),
    '--lt': safeColor(line.text_color, DEFAULT_LINE_TEXT),
  });
  return html`<span class="lp ${shape} ${label.length > 3 ? 'long' : ''}" style=${style}
    >${label}</span
  >`;
}

/** Pictogramme de mode suivi de l'indice de ligne, lus ensemble par un lecteur d'écran. */
export function picto(line: LineInfo): TemplateResult {
  const label = `${modeName(line)} ${t('mode.line', { label: lineText(line) })}`;
  return html`<span class="picto" role="img" aria-label=${label}
    >${modePicto(line)}${linePicto(line)}</span
  >`;
}

function modeName(line: LineInfo): string {
  if (line.mode === 'metro') return t('mode.metro');
  if (line.mode === 'tram') return t('mode.tram');
  if (line.mode === 'rail') return isRer(line) ? t('mode.rer') : t('mode.rail');
  if (line.mode === 'cableway' || line.mode === 'funicular') return t('mode.cable');
  return t('mode.bus');
}

/** La colonne « temps » d'un passage, avec la pastille de retard éventuelle. */
export function timeCell(dep: Departure, now: number, timeZone: string): TemplateResult {
  const label = timeLabel(dep, now, timeZone);
  const delay = delayOf(dep, timeZone);
  const classes = ['time', label.kind];
  if (label.theoretical) classes.push('theoretical');
  if (label.blink) classes.push('blink');
  return html`<span
    class=${classes.join(' ')}
    title=${label.theoretical ? t('common.theoretical') : nothing}
    >${label.text}${label.unit ? html`<small>${label.unit}</small>` : nothing}${
      delay
        ? html`<span class="delay" title=${t('common.planned_at', { time: delay.planned })}
            >+${delay.minutes}</span
          >`
        : nothing
    }</span
  >`;
}

/** La liste dépliée des messages trafic. Le texte garde ses retours à la ligne par CSS. */
export function messageList(messages: readonly TrafficMessage[]): TemplateResult {
  return html`<ul class="messages">
    ${messages.map(
      (m) =>
        html`<li class=${severityClass(m.severity)}>
          ${m.title ? html`<div class="msg-title">${m.title}</div>` : nothing}
          <div class="msg-text">${m.text}</div>
        </li>`
    )}
  </ul>`;
}

/** Un message d'état (vide, indisponible, introuvable). */
export const notice = (text: string, extra = ''): TemplateResult =>
  html`<div class="empty ${extra}">${text}</div>`;
