import { vi } from 'vitest';
import '../../src/index';
import { NOW } from './data';

export interface MountableElement extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  readonly updateComplete: Promise<unknown>;
}

/**
 * Monte une carte à l'heure fixe NOW. Seule `Date` est simulée : les
 * microtâches de Lit et les minuteries du socle restent réelles, sauf si le
 * test demande `timers: true`.
 */
export async function mountCard<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  config: Record<string, unknown>,
  hass: unknown,
  options: { timers?: boolean } = {}
): Promise<HTMLElementTagNameMap[K] & MountableElement> {
  vi.useFakeTimers({
    toFake: options.timers
      ? ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']
      : ['Date'],
  });
  vi.setSystemTime(NOW);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- chaque balise du projet est déclarée dans HTMLElementTagNameMap (src/index.ts) et dérive du socle, qui porte setConfig, hass et updateComplete ; TypeScript ne peut pas le vérifier génériquement à travers K.
  const el = document.createElement(tagName) as HTMLElementTagNameMap[K] & MountableElement;
  el.setConfig({ type: `custom:${tagName}`, ...config });
  el.hass = hass;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

export const text = (el: HTMLElement): string =>
  (el.shadowRoot?.textContent ?? '').replace(/\s+/g, ' ').trim();

export const $ = (el: HTMLElement, selector: string): Element | null =>
  el.shadowRoot?.querySelector(selector) ?? null;

/** Clique le bouton désigné (le n-ième correspondant) et attend le repeint. */
export async function click(el: MountableElement, selector: string, index = 0): Promise<void> {
  const button = $$(el, selector)[index];
  if (!(button instanceof HTMLButtonElement))
    throw new Error(`aucun bouton « ${selector} » n°${index}`);
  button.click();
  await el.updateComplete;
}

export const $$ = (el: HTMLElement, selector: string): Element[] => [
  ...(el.shadowRoot?.querySelectorAll(selector) ?? []),
];
