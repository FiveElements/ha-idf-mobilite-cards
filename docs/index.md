# IDF Mobilités — Cartes

Des cartes Lovelace qui affichent, dans un tableau de bord Home Assistant
et dans le style de la signalétique **Île-de-France Mobilités**, les données
temps réel de l'intégration
[Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite) :
prochains départs, état du trafic, prochain passage, heure à laquelle partir, info trafic réseau, collecte et quota PRIM.

![Trois des six cartes : prochains départs, état du trafic et prochain passage](assets/apercu.svg)

*Illustration synthétique : les arrêts sont des arrêts publics, les horaires
et les messages sont inventés.*

## Les cartes

| Carte | Type | À quoi elle sert |
| --- | --- | --- |
| [Prochains départs](cartes/tableau-des-departs.md) | `custom:idf-mobilite-board-card` | Le tableau d'un écran en station, pour un ou plusieurs arrêts |
| [État du trafic](cartes/etat-du-trafic.md) | `custom:idf-mobilite-traffic-card` | L'état de chaque ligne desservie par vos arrêts |
| [Prochain passage](cartes/prochain-passage.md) | `custom:idf-mobilite-next-card` | Une tuile compacte, filtrée sur une ligne ou une destination |
| [Partir maintenant](cartes/partir-maintenant.md) | `custom:idf-mobilite-leave-card` | Quand partir à pied pour attraper le prochain passage |
| [Info trafic réseau](cartes/info-trafic-reseau.md) | `custom:idf-mobilite-network-card` | Toutes les lignes suivies, sans doublon ; sans configuration, tous les arrêts |
| [Collecte et quota](cartes/collecte-et-quota.md) | `custom:idf-mobilite-collect-card` | Le rythme de relevé de vos arrêts et le quota PRIM du jour |

Le rendu — pictogrammes, couleurs, thèmes — est décrit dans
[Le style IDFM](style-idfm.md).

## Prérequis

L'intégration [Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite)
doit être installée et configurée : c'est elle qui interroge l'API PRIM et
crée **un appareil par arrêt suivi**. Les cartes lisent le capteur
« Prochain départ » de cet appareil (la carte collecte lit aussi les
capteurs de l'appareil « API PRIM ») ; elles n'appellent aucun service et ne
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
| *Aucun arrêt Île-de-France Mobilités configuré* | Carte Info trafic réseau : l'intégration n'a aucun arrêt |
| *Arrêt introuvable : …* | L'appareil n'a pas de capteur « Prochain départ », ou l'identifiant explicite n'existe pas |
| *Chargement…* | Le capteur est inscrit mais pas encore chargé, pendant la première minute de la carte (démarrage de Home Assistant) |
| *Données PRIM indisponibles* | Le capteur existe mais est indisponible (intégration en échec, API injoignable) ; la carte trafic l'écrit sous la forme *« arrêt » : données PRIM indisponibles…* |
| *Données de 09:52 : mise à jour en échec* | Un quai de l'arrêt n'a pas répondu au dernier relevé (l'intégration garde ses passages encore à venir), ou le dernier relevé date de plus de 20 minutes ; les horaires concernés passent en italique atténué. Un relevé d'un autre jour porte sa date : *Données du 11/12 à 18:00* |
| *Interrogation suspendue…* | L'intégration n'interroge plus l'arrêt d'elle-même (attribut `polling` à `false`) et le dernier relevé date de plus de 20 min. Une automatisation qui appelle `homeassistant.update_entity` garde l'arrêt frais : le bandeau ne paraît pas |
| *Synchronisation désactivée…* | La synchronisation de l'arrêt est désactivée dans l'intégration (`sync_mode` à `off`, v0.5) : un seul bandeau neutre par carte, avec l'heure du plus ancien relevé. Il remplace *Interrogation suspendue…* et, pour un relevé seulement ancien, *mise à jour en échec* |
| *Temps de marche indisponible* | Partir maintenant : l'intégration publie le trajet à pied sans temps de marche |
| *Aucun départ prévu* | Les données sont là, la liste est vide (fin de service) |

Le texte brut d'une erreur n'est jamais affiché : il peut contenir des
détails techniques sans intérêt pour l'usager.

## Versions de l'intégration

Les cartes lisent l'attribut `contract_version` du capteur « Prochain
départ ». Les clés du contrat v1 sont toutes **facultatives** : face à une
intégration plus ancienne, la carte retombe sur sa propre logique et
s'affiche comme avant.

| Clé (contrat v1) | Ce que la carte en fait | Sans elle |
| --- | --- | --- |
| `departures[].running` | Décide si un passage peut se prendre (la tuile saute les autres) | Statut : supprimé, parti, manqué, non desservi |
| `departures[].leave_at` | « Partir dans 4 min » (tuile, Partir maintenant) et pastille piéton (tableau) | Rien ; *Trajet à pied non configuré* (Partir maintenant) |
| `walk` (`minutes`, `distance_m`, `warn_before`) | « 7 min à pied (550 m) » à côté du nom de l'arrêt ; une distance sans minutes ne s'affiche pas. `warn_before` : seuil d'alerte de Partir maintenant | Rien ; seuil de 5 min |
| `traffic_status` (arrêt et `lines[]`) | État du trafic affiché, sauf un « interrompu » qu'aucun message n'interrompt (panne d'ascenseur) | Déduit des messages |
| `messages[].category`, `scope` | « Interrompu » pour `interrupted`, icône d'ascenseur pour `equipment`, mention « À cet arrêt » ou « Tout le réseau » | Effet `NO_SERVICE` et sévérité |
| `polling` | Bandeau « Interrogation suspendue » si le relevé a plus de 20 min | Interrogation supposée active |
| `interest`, `interest_reason`, `poll_interval`, `freshness`, `data_age`, `next_poll` (intégration v0.4.0) | Niveau de collecte, raison, intervalle, fraîcheur et prochain relevé (carte collecte) | « Données de collecte non disponibles » |

Si l'intégration publie un contrat plus récent que v1, la carte s'affiche
quand même et le dit une fois dans la console du navigateur.

## Licence

Ce projet est distribué sous licence MIT.
