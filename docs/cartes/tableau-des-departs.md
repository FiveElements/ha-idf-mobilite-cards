# Prochains départs

`custom:idf-mobilite-board-card` — le tableau des prochains passages, à la
manière d'un écran en station. Une section par arrêt, une rangée par ligne
et destination, les minutes restantes en jaune.

![Carte prochains départs, thème sombre](../assets/apercu.svg)

*Illustration synthétique : la carte de gauche. Horaires et messages inventés.*

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | appareil ou liste d'appareils | — | Le ou les arrêts (appareils de l'intégration) |
| `entity` / `entities` | identifiant(s) | — | Capteur(s) « Prochain départ » explicites, utilisés seulement sans `device_id` |
| `title` | texte | — | Titre affiché en tête de carte |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |
| `layout` | `grouped` \| `list` | `grouped` | Groupé par ligne + destination, ou liste chronologique |
| `max_departures` | 1 à 30 | `8` | Nombre de rangées par arrêt |
| `times_per_row` | 1 à 4 | `2` | Horaires affichés par rangée en mode groupé |
| `show_messages` | booléen | `true` | Bandeau des messages trafic, dépliable |
| `show_platform` | booléen | `true` | Voie ou quai, quand l'API la publie |
| `show_clock` | booléen | `true` | Horloge dans l'en-tête |
| `show_mission` | booléen | `true` | Code mission des trains (quatre lettres) |
| `show_leave` | booléen | `true` | Temps de marche et pastille « partir dans » ; ne s'affiche que si l'intégration publie la marche jusqu'à l'arrêt |

## Exemple

```yaml
type: custom:idf-mobilite-board-card
device_id:
  - 0123456789abcdef0123456789abcdef
  - fedcba9876543210fedcba9876543210
title: Départs
theme: dark
layout: grouped
max_departures: 6
times_per_row: 2
```

## Ce que la colonne « temps » affiche

| Affichage | Quand |
| --- | --- |
| `7 min` | Départ dans moins d'une heure, suivi temps réel |
| *`7 min`* (italique, atténué) | Horaire théorique, sans suivi temps réel, ou horaire d'un quai qui n'a pas répondu au dernier relevé |
| `11:15` | Départ dans une heure ou plus |
| **À quai** (pulse) | Le véhicule est à l'arrêt |
| **À l'approche** (pulse) | Départ prévu entre une minute avant et une minute après maintenant ; en italique atténué s'il n'y a pas de suivi temps réel |
| *(rangée retirée)* | Départ dépassé de plus d'une minute : le passage est parti, la carte le retire sans attendre la mise à jour suivante de l'intégration |
| `Supprimé`, `Parti`, `Non desservi` | Statut publié par l'API ; une rangée dont aucun passage ne roule est barrée |
| pastille orange `+3` | Retard en minutes, après l'horaire ; l'horaire prévu s'affiche au survol. Jamais à côté de « À quai » ni d'un passage qu'on ne peut plus prendre |
| `—` | Horaire inconnu |

En mode groupé, une rangée montre au moins un passage qui roule s'il y en a
un : un jour de grève, « Supprimé Supprimé » ne cache pas le train suivant.

« À quai » et « À l'approche » pulsent quatre fois (moins de cinq secondes),
sans jamais disparaître, puis restent fixes ; rien ne bouge si le système
demande de réduire les animations (`prefers-reduced-motion`). Le compte à
rebours est recalculé dans le navigateur, sans requête, à chaque quart de
minute de l'heure murale : l'horloge d'en-tête change à la minute pile, même
après une mise en veille de la tablette.

La voie est libellée « Voie » (train, RER) ou « Quai » (autres modes). Une
colonne de la largeur d'un téléphone (moins de 420 px) passe la destination
sur deux lignes, garde un seul horaire par rangée et retire ce libellé.

## Partir à pied

Quand l'intégration connaît le temps de marche jusqu'à l'arrêt (contrat
v1), l'en-tête de l'arrêt l'indique (« 7 min à pied », ou « 7 min à pied
(550 m) » si la distance est publiée) et chaque rangée porte
une pastille piéton « 4 min » : le temps avant de partir pour le premier
passage encore attrapable. Un passage trop juste à pied voit son horaire
atténué. `show_leave: false` masque le tout.

## Données non actualisées

Si un quai de l'arrêt n'a pas répondu au dernier relevé, l'intégration garde
ses passages encore à venir : la carte l'écrit sous l'en-tête (« Données de
09:52 : mise à jour en échec ») et passe ces horaires en italique atténué.
Elle fait de même quand le dernier relevé date de plus de 20 minutes. Si
l'intégration n'interroge plus l'arrêt d'elle-même et que ce relevé est
ancien, un bandeau « Interrogation suspendue » remplace « Aucun départ
prévu ». Des relevés déclenchés par une automatisation
(`homeassistant.update_entity`) n'affichent pas ce bandeau.

Si la synchronisation de l'arrêt est désactivée dans l'intégration (pause
voulue, par exemple hors de la plage du matin), la carte n'affiche ni
« Interrogation suspendue » ni « mise à jour en échec » pour un relevé
simplement ancien : un seul bandeau neutre, en tête de carte même avec
plusieurs arrêts concernés, dit « Synchronisation désactivée : horaires et
messages ne sont pas actualisés (données de 07:58) », à l'heure du plus
ancien relevé de ces arrêts. Les horaires anciens restent en italique
atténué, et un quai en échec reste signalé.

## Le bandeau des messages

Sous chaque arrêt, un bandeau nomme les lignes touchées par un message
trafic : « Perturbations sur » suivi de leurs indices (orange), « Interruptions
sur » (rouge) ou « Informations sur » (bleu). Si aucune ligne n'est
reconnue, il compte les messages (« 2 perturbations en cours »). Une
interruption démentie par un passage temps réel qui roule encore sur chaque
ligne visée est partielle, comme sur la carte trafic : le bandeau dit alors
« Perturbations sur ». Un clic le
déplie : cinq messages au plus, puis « Afficher les N autres messages », qui
devient « Afficher moins ». Un
liseré coloré distingue les perturbations des informations. L'état déplié
reste propre à l'écran et n'est jamais écrit dans la configuration.

Dans une vue en sections, la carte occupe au moins six colonnes : en deçà, la
destination n'a plus de place.
