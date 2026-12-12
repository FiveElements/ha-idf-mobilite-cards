# Partir maintenant

`custom:idf-mobilite-leave-card` — quand quitter la maison pour attraper le
prochain passage : un grand compte à rebours « Partir dans 8 min », puis
« Partez maintenant », l'heure de départ conseillée, la ligne, la destination
et l'heure de passage du départ visé, puis les passages suivants qu'on peut
encore attraper à pied.

![La carte Partir maintenant, thème sombre](../assets/partir-maintenant.svg)

*Illustration synthétique : arrêt public, marche et horaires inventés.*

## Prérequis

La carte lit ce que l'intégration calcule pour le **trajet à pied** de
l'arrêt (contrat v1) : la marche jusqu'à l'arrêt (`walk`) et l'heure de
départ conseillée de chaque passage (`departures[].leave_at`). Le trajet à
pied se règle dans l'intégration ; la carte ne calcule ni distance ni temps
de marche. Sans lui (intégration plus ancienne, ou trajet désactivé), la
carte affiche *Trajet à pied non configuré dans l'intégration*. Si
l'intégration publie le trajet sans pouvoir donner le temps de marche, elle
affiche *Temps de marche indisponible* et continue d'utiliser les heures de
départ conseillées publiées.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | appareil | — | L'arrêt (un seul ; d'une liste, seul le premier est suivi) |
| `entity` | identifiant | — | Capteur « Prochain départ » explicite, utilisé seulement sans `device_id` |
| `title` | texte | — | Titre de la carte |
| `count` | 0 à 4 | `2` | Passages suivants affichés sous le départ visé |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |

## Exemple

```yaml
type: custom:idf-mobilite-leave-card
device_id: 0123456789abcdef0123456789abcdef
count: 2
```

## Ce qui s'affiche

- **Le départ visé** : le premier passage qui roule (ni supprimé, ni parti,
  ni non desservi), dont l'heure de départ conseillée n'est pas passée.
  « Partez maintenant » s'affiche pendant toute la minute de l'heure
  conseillée, puis la carte passe au passage suivant. Le décompte se fait
  dans le navigateur, sans requête, en minutes arrondies vers le haut, comme
  l'intégration : 30 s avant l'heure conseillée, la carte dit « Partir dans
  1 min », et « Partez maintenant » une fois l'heure atteinte.
- **L'alerte** : quand il reste au plus le délai d'« Avertissement » réglé
  dans l'intégration (`walk.warn_before`, 5 min s'il n'est pas publié), le
  compte à rebours passe en orange avec une bordure, et *Il est temps de
  partir* s'affiche dessous avec une icône d'alerte : l'alerte ne tient pas
  à la seule couleur. Le compte à rebours pulse quatre fois, sauf si le
  système demande de réduire les animations ; le texte, lui, reste fixe.
- **La marche** : « 8 min à pied (580 m) » à côté du nom de l'arrêt.
- **L'état du trafic** de la ligne du départ visé, s'il n'est pas normal.
- **Les passages suivants** atteignables, avec leur heure de départ :
  « partir à 10:12 ».
- *Aucun départ atteignable* : aucun passage ne peut plus être attrapé à
  pied.

Une interrogation suspendue, une synchronisation désactivée ou des horaires
non actualisés sont signalés comme sur le [tableau des départs](tableau-des-departs.md#donnees-non-actualisees).
Quand l'horaire du départ visé n'est plus actualisé (quai en échec, ou
dernier relevé de plus de 20 min, synchronisation désactivée comprise), le
compte à rebours, l'heure conseillée et les passages suivants concernés
s'écrivent en *italique*, comme un horaire théorique, et ne déclenchent
jamais l'alerte : le passage a pu changer depuis.

Sur une carte étroite (moins de 300 px), la destination passe sur deux
lignes et la voie sur sa propre ligne ; l'horaire n'est jamais coupé.

Un `device_id` en liste est ramené à son premier appareil ; l'éditeur
visuel, qui ne propose qu'un appareil, passe alors en YAML avec un message.

La carte occupe une demi-largeur dans une vue en sections.
