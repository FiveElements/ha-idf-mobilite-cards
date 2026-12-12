import { css } from 'lit';

/*
 * Styles communs aux trois cartes.
 *
 * Les couleurs écrites ici sont celles de la signalétique Île-de-France
 * Mobilités (bleu nuit #141b4d, jaune #ffcd00) : c'est l'objet même des
 * thèmes dark et light. Le thème ha, lui, ne lit que les variables CSS de
 * Home Assistant.
 *
 * Aucun guillemet oblique dans ce fichier, commentaires compris : tout le
 * fichier est un gabarit css, et un guillemet oblique le fermerait.
 */
export const baseStyles = css`
  :host {
    display: block;
  }
  ha-card {
    display: block;
    overflow: hidden;
    --idf-ok: #00a88f;
    --idf-info: #3d6ee0;
    --idf-warn: #ff8c00;
    --idf-stop: #e2001a;
    background: var(--idf-bg);
    color: var(--idf-fg);
    font-family: 'Parisine', 'Parisine Office', 'Helvetica Neue', Arial, sans-serif;
  }
  ha-card.theme-dark {
    --idf-bg: #141b4d;
    --idf-fg: #ffffff;
    --idf-muted: #b6bde3;
    --idf-accent: #ffcd00;
    --idf-time: #ffcd00;
    --idf-line: rgba(255, 255, 255, 0.14);
    --idf-sep: rgba(0, 0, 0, 0.28);
    --idf-mode-bg: #ffffff;
    --idf-mode-fg: #141b4d;
    --idf-status: #ff8a80;
  }
  ha-card.theme-light {
    --idf-bg: #ffffff;
    --idf-fg: #141b4d;
    --idf-muted: #5d6385;
    --idf-accent: #141b4d;
    --idf-time: #141b4d;
    --idf-line: #e3e5ef;
    --idf-sep: #f1f2f7;
    --idf-mode-bg: #141b4d;
    --idf-mode-fg: #ffffff;
    --idf-status: var(--idf-stop);
  }
  ha-card.theme-ha {
    --idf-bg: var(--ha-card-background, var(--card-background-color));
    --idf-fg: var(--primary-text-color);
    --idf-muted: var(--secondary-text-color);
    --idf-accent: var(--primary-color);
    --idf-time: var(--primary-color);
    --idf-line: var(--divider-color);
    --idf-sep: var(--secondary-background-color);
    --idf-mode-bg: var(--primary-text-color);
    --idf-mode-fg: var(--card-background-color, #fff);
    --idf-status: var(--error-color, var(--idf-stop));
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px 6px;
  }
  .title {
    font-size: 1.15em;
    font-weight: 800;
    margin: 0;
  }
  .clock-now {
    font-variant-numeric: tabular-nums;
    font-weight: 800;
    font-size: 1.1em;
    color: var(--idf-time);
  }

  .picto {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }
  .mp {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 26px;
    min-width: 26px;
    box-sizing: border-box;
    border-radius: 5px;
    background: var(--idf-mode-bg);
    color: var(--idf-mode-fg);
    font-weight: 900;
    font-size: 15px;
  }
  .mp.metro {
    border-radius: 50%;
  }
  .mp.rer {
    font-size: 10px;
    padding: 0 3px;
    letter-spacing: -0.2px;
  }
  .mp.icon ha-icon {
    --mdc-icon-size: 19px;
  }
  .lp {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 26px;
    min-width: 26px;
    box-sizing: border-box;
    padding: 0 6px;
    font-weight: 900;
    font-size: 15px;
    line-height: 1;
    background: var(--lc);
    color: var(--lt);
  }
  .lp.metro {
    border-radius: 50%;
    padding: 0;
    width: 26px;
  }
  .lp.metro.long {
    border-radius: 13px;
    width: auto;
    padding: 0 6px;
  }
  .lp.rail {
    border-radius: 6px;
  }
  .lp.tram {
    background: #ffffff;
    color: #000000;
    border-top: 4px solid var(--lc);
    border-bottom: 4px solid var(--lc);
    border-radius: 0;
  }
  .lp.bus {
    border-radius: 2px;
    min-width: 40px;
  }

  .time {
    position: relative;
    min-width: 46px;
    text-align: right;
    font-weight: 900;
    font-size: 1.3em;
    font-variant-numeric: tabular-nums;
    color: var(--idf-time);
  }
  .time small {
    font-size: 0.52em;
    margin-left: 2px;
    font-weight: 700;
  }
  .time.theoretical {
    color: var(--idf-fg);
    opacity: 0.7;
    font-style: italic;
    font-weight: 700;
  }
  .time.clock {
    font-size: 1.05em;
  }
  .time.now {
    font-size: 0.85em;
  }
  .time.status,
  .time.unknown {
    font-size: 0.8em;
    color: var(--idf-status);
  }
  .delay {
    position: absolute;
    top: -8px;
    right: -6px;
    font-size: 0.48em;
    padding: 0 3px;
    border-radius: 3px;
    background: var(--idf-warn);
    color: #000000;
    font-style: normal;
  }
  .blink {
    animation: blink 1.2s steps(2, start) infinite;
  }
  @keyframes blink {
    to {
      visibility: hidden;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .blink {
      animation: none;
    }
  }

  .empty {
    padding: 10px 16px;
    color: var(--idf-muted);
    border-top: 1px solid var(--idf-line);
  }
  .empty.problem {
    color: var(--idf-status);
  }
  .banner {
    margin: 6px 12px 10px;
    border-radius: 8px;
    overflow: hidden;
    border-left: 4px solid var(--bc);
    background: color-mix(in srgb, var(--bc) 14%, transparent);
  }
  .banner.info {
    --bc: var(--idf-info);
  }
  .banner.warn {
    --bc: var(--idf-warn);
  }
  .banner.stop {
    --bc: var(--idf-stop);
  }
  button.toggle {
    all: unset;
    box-sizing: border-box;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
  }
  button.toggle:focus-visible {
    outline: 2px solid var(--idf-accent);
    outline-offset: -2px;
  }
  button.toggle[disabled] {
    cursor: default;
  }
  .banner button.toggle {
    padding: 8px 10px;
    font-weight: 700;
  }
  .banner .lead {
    color: var(--bc);
  }
  .chev {
    margin-left: auto;
  }
  ul.messages {
    list-style: none;
    margin: 0;
    padding: 0 10px 8px;
  }
  ul.messages li {
    padding: 8px 0;
    border-top: 1px solid var(--idf-line);
    font-size: 0.9em;
    line-height: 1.4;
  }
  .msg-title {
    font-weight: 800;
    margin-bottom: 2px;
  }
  .msg-text {
    color: var(--idf-muted);
    white-space: pre-line;
  }
`;
