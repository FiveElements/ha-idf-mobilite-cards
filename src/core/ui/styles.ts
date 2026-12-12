import { css } from 'lit';

/*
 * Styles communs aux cartes.
 *
 * Les couleurs écrites ici sont celles de la signalétique Île-de-France
 * Mobilités (bleu nuit #141b4d, jaune #ffcd00) : c'est l'objet même des
 * thèmes dark et light. Le thème ha lit les variables CSS de Home Assistant,
 * sauf les teintes de statut, écrites en dur pour tenir le contraste.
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
    /* Les cartes adaptent leurs rangées à leur propre largeur, pas à celle de l écran. */
    container-type: inline-size;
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
    /* Le bleu de base fait 3,0:1 sur le fond teinté du bandeau : un bleu plus clair (4,5:1). */
    --idf-info: #6f94ff;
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
    /*
     * Sur fond blanc, l orange et le vert de la signalétique tombent sous
     * 3:1 (2,3:1 et 3,0:1) : des teintes plus sombres, de même famille.
     */
    --idf-warn: #b35c00;
    --idf-ok: #00806d;
  }
  ha-card.theme-ha {
    --idf-bg: var(--ha-card-background, var(--card-background-color));
    --idf-fg: var(--primary-text-color);
    --idf-muted: var(--secondary-text-color);
    /*
     * Le bleu primaire de Home Assistant (#03a9f4 par défaut) donne 2,6:1 sur
     * une carte blanche : les temps d attente et le contour de focus prennent
     * la couleur du texte, qui contraste dans tous les thèmes.
     */
    --idf-accent: var(--primary-text-color);
    --idf-time: var(--primary-text-color);
    --idf-line: var(--divider-color);
    --idf-sep: var(--secondary-background-color);
    --idf-mode-bg: var(--primary-text-color);
    --idf-mode-fg: var(--card-background-color, #fff);
    /*
     * Les teintes sombres du thème light : 4,7:1 et 4,9:1 sur une carte
     * blanche, 3,6:1 et 3,5:1 sur la carte sombre par défaut (#1c1c1c). La
     * variable warning-color de Home Assistant (#ffa600) ne fait que 2:1 sur blanc.
     */
    --idf-warn: #b35c00;
    --idf-ok: #00806d;
    /*
     * Le rouge d erreur de Home Assistant (#db4437) fait 4,3:1 sur blanc. Mêlé
     * à la couleur du texte, il fonce sur une carte claire (6,5:1) et s éclaircit
     * sur une carte sombre (5,5:1) : le thème de l utilisateur peut être l un ou l autre.
     */
    --idf-status: color-mix(in srgb, var(--error-color, #db4437) 70%, var(--primary-text-color));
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

  .tc {
    display: inline-flex;
    align-items: flex-start;
    justify-content: flex-end;
    min-width: 46px;
  }
  /*
   * Trop juste pour partir à pied : atténué en couleur, pas en opacité (qui
   * tombait sous 4,5:1), et sans l opacité d un horaire théorique.
   */
  .tc.late .time {
    color: var(--idf-muted);
    opacity: 1;
  }
  .time {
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
  /* En ligne, après l horaire : en absolu, la pastille chevauchait la rangée du dessus. */
  .delay {
    margin-left: 2px;
    font-size: 0.65em;
    font-weight: 800;
    padding: 0 3px;
    border-radius: 3px;
    background: var(--idf-warn);
    color: #000000;
    line-height: 1.3;
  }
  .theme-light .delay,
  .theme-ha .delay {
    color: #ffffff;
  }
  /*
   * À quai et À l approche pulsent sans jamais disparaître : un clignotement
   * en visibility rendait le texte invisible la moitié du temps, et le
   * retirait de l arbre d accessibilité. Quatre pulsations (moins de 5 s,
   * WCAG 2.2.2), puis le texte reste fixe.
   */
  .blink {
    animation: pulse 1.2s ease-in-out 4;
  }
  @keyframes pulse {
    50% {
      opacity: 0.4;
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
  .empty.state {
    color: var(--idf-fg);
    font-weight: 600;
    font-size: 0.9em;
  }
  .empty.state::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 8px;
    border-radius: 50%;
    background: var(--idf-warn);
  }
  /* Synchronisation désactivée : une pause voulue, en bleu information, ni orange ni rouge. */
  .empty.state.sync-off::before {
    background: var(--idf-info);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .leave {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 0.8em;
    font-weight: 700;
    color: var(--idf-fg);
  }
  .leave ha-icon {
    --mdc-icon-size: 16px;
  }
  .leave.now {
    color: var(--idf-time);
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
    padding: 8px 0 8px 10px;
    border-top: 1px solid var(--idf-line);
    border-left: 3px solid var(--idf-info);
    font-size: 0.9em;
    line-height: 1.4;
  }
  ul.messages li.perturbation {
    border-left-color: var(--idf-warn);
  }
  ul.messages li.commercial {
    border-left-color: var(--idf-line);
  }
  .msg-icon {
    --mdc-icon-size: 18px;
    float: right;
    color: var(--idf-muted);
  }
  .scope {
    display: inline-block;
    margin-bottom: 2px;
    padding: 0 5px;
    border-radius: 4px;
    font-size: 0.8em;
    font-weight: 700;
    color: var(--idf-bg);
    background: var(--idf-muted);
  }
  button.more {
    all: unset;
    box-sizing: border-box;
    cursor: pointer;
    display: block;
    width: 100%;
    padding: 8px 10px;
    font-weight: 700;
    font-size: 0.9em;
    text-decoration: underline;
  }
  button.more:focus-visible {
    outline: 2px solid var(--idf-accent);
    outline-offset: -2px;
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
