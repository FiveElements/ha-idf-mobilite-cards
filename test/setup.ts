import { afterEach, vi } from 'vitest';

/**
 * Remise à zéro entre deux tests : les cartes montées restent sinon dans le
 * document (et leur minuterie de 15 s avec elles), et une horloge simulée
 * laissée en place fausserait les comptes à rebours du test suivant.
 */
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});
