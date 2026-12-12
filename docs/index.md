# IDF Mobilités — Cartes

Trois cartes Lovelace qui affichent, dans un tableau de bord Home Assistant
et dans le style de la signalétique **Île-de-France Mobilités**, les données
temps réel de l'intégration
[Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite) :
prochains départs, état du trafic et prochain passage.

![Les trois cartes : prochains départs, état du trafic et prochain passage](assets/apercu.svg)

*Illustration synthétique : les arrêts sont des arrêts publics, les horaires
et les messages sont inventés.*

## Les trois cartes

| Carte | Type | À quoi elle sert |
| --- | --- | --- |
| [Prochains départs](cartes/tableau-des-departs.md) | `custom:idf-mobilite-board-card` | Le tableau d'un écran en station, pour un ou plusieurs arrêts |
| [État du trafic](cartes/etat-du-trafic.md) | `custom:idf-mobilite-traffic-card` | L'état de chaque ligne desservie par vos arrêts |
| [Prochain passage](cartes/prochain-passage.md) | `custom:idf-mobilite-next-card` | Une tuile compacte, filtrée sur une ligne ou une destination |

Le rendu — pictogrammes, couleurs, thèmes — est décrit dans
[Le style IDFM](style-idfm.md).

## Prérequis

L'intégration [Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite)
doit être installée et configurée : c'est elle qui interroge l'API PRIM et
crée **un appareil par arrêt suivi**. Les cartes lisent le capteur
« Prochain départ » de cet appareil ; elles n'appellent aucun service et ne
déclenchent aucune requête.

Home Assistant **2026.12.2** ou plus récent.

## Installation

Par [HACS](https://hacs.xyz), en dépôt personnalisé :

1. HACS → ⋯ → **Dépôts personnalisés** ;
2. dépôt `https://github.com/FiveElements/ha-idf-mobilite-cards`,
   catégorie **Dashboard** ;
3. installez **IDF Mobilités — Cartes** ;
4. rechargez le navigateur (vider le cache si une ancienne version reste).

HACS déclare la ressource `idf-mobilite-cards.js` tout seul.

## Ajouter une carte

Modifier le tableau de bord → **Ajouter une carte** → cherchez
« IDF Mobilités ». L'éditeur visuel propose l'**appareil** de l'arrêt —
jamais un identifiant d'entité : la carte retrouve elle-même le capteur
« Prochain départ » de l'appareil, et continue de fonctionner si vous
renommez l'entité.

En YAML, l'identifiant d'appareil se lit dans *Paramètres → Appareils et
services → Appareils*, dans l'adresse de la page de l'appareil. Pour une
configuration avancée, `entity` ou `entities` acceptent aussi
directement le capteur « Prochain départ »
(`sensor.arret_demo_prochain_depart` dans les exemples, identifiant
fictif). Ils ne servent que **sans** `device_id` : dès qu'un appareil est
renseigné, il prime, et `entity` / `entities` sont ignorés. Ainsi, choisir
un autre arrêt dans l'éditeur visuel prend toujours effet, même si le YAML
garde une ancienne surcharge.

## Ce qui s'affiche quand ça ne va pas

| Message | Cause |
| --- | --- |
| *Choisissez un arrêt dans l'éditeur de la carte.* | Aucun `device_id` ni `entity` configuré |
| *Arrêt introuvable : …* | L'appareil n'a pas de capteur « Prochain départ », ou l'identifiant explicite n'existe pas |
| *Données PRIM indisponibles* | Le capteur existe mais est indisponible (intégration en cours de chargement, API injoignable) ; la carte trafic l'écrit sous la forme *« arrêt » : données PRIM indisponibles…* |
| *Aucun départ prévu* | Les données sont là, la liste est vide (fin de service) |

## Licence

Ce projet est distribué sous licence MIT.
