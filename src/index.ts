// Point d'entrée du module de cartes.
//
// Chaque carte s'enregistre auprès du navigateur et du sélecteur de cartes
// de Home Assistant au chargement du module. C'est le seul fichier qui les
// connaît toutes.
import { t } from './localize';
import { defineCard } from './core/registry';
import { IdfMobiliteBoardCard, TAG as BOARD } from './cards/board';
import { IdfMobiliteTrafficCard, TAG as TRAFFIC } from './cards/traffic';
import { IdfMobiliteNextCard, TAG as NEXT } from './cards/next';
import { IdfMobiliteLeaveCard, TAG as LEAVE } from './cards/leave';
import { IdfMobiliteNetworkCard, TAG as NETWORK } from './cards/network';
import { IdfMobiliteCollectCard, TAG as COLLECT } from './cards/collect';

/**
 * La version annoncée en console. Le tag de publication est la seule
 * version : `release.yml` le passe au build (`CARDS_VERSION`), qui l'injecte
 * ici (`define` dans vite.config.ts). Hors publication, elle vaut `dev`.
 */
export const VERSION: string = IDF_CARDS_VERSION;

defineCard(BOARD, IdfMobiliteBoardCard, t('board.name'), t('board.description'));
defineCard(TRAFFIC, IdfMobiliteTrafficCard, t('traffic_card.name'), t('traffic_card.description'));
defineCard(NEXT, IdfMobiliteNextCard, t('next.name'), t('next.description'));
defineCard(LEAVE, IdfMobiliteLeaveCard, t('leave_card.name'), t('leave_card.description'));
defineCard(NETWORK, IdfMobiliteNetworkCard, t('network_card.name'), t('network_card.description'));
defineCard(COLLECT, IdfMobiliteCollectCard, t('collect.name'), t('collect.description'));

console.info(
  `%c IDF-MOBILITE-CARDS %c ${VERSION}`,
  'background:#141b4d;color:#ffcd00;font-weight:700',
  ''
);

declare global {
  interface HTMLElementTagNameMap {
    'idf-mobilite-board-card': IdfMobiliteBoardCard;
    'idf-mobilite-traffic-card': IdfMobiliteTrafficCard;
    'idf-mobilite-next-card': IdfMobiliteNextCard;
    'idf-mobilite-leave-card': IdfMobiliteLeaveCard;
    'idf-mobilite-network-card': IdfMobiliteNetworkCard;
    'idf-mobilite-collect-card': IdfMobiliteCollectCard;
  }
}

export {
  IdfMobiliteBoardCard,
  IdfMobiliteTrafficCard,
  IdfMobiliteNextCard,
  IdfMobiliteLeaveCard,
  IdfMobiliteNetworkCard,
  IdfMobiliteCollectCard,
};
