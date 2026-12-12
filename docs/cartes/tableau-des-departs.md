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
| *`7 min`* (italique, atténué) | Horaire théorique, sans suivi temps réel |
| `11:15` | Départ dans une heure ou plus |
| **À quai** (clignote) | Le véhicule est à l'arrêt |
| **À l'approche** (clignote) | Départ prévu entre une minute avant et une minute après maintenant ; en italique atténué s'il n'y a pas de suivi temps réel |
| *(rangée retirée)* | Départ dépassé de plus d'une minute : le passage est parti, la carte le retire sans attendre la mise à jour suivante de l'intégration |
| `Supprimé`, `Parti`, `Non desservi` | Statut publié par l'API ; une rangée entièrement supprimée est barrée |
| pastille orange `+3` | Retard en minutes ; l'horaire prévu s'affiche au survol |

Le clignotement s'arrête si le système demande de réduire les animations
(`prefers-reduced-motion`). Le compte à rebours est recalculé dans le
navigateur, sans requête, toutes les 15 secondes à partir de chaque
changement de minute : l'horloge d'en-tête change à la minute pile.

## Le bandeau des messages

Sous chaque arrêt, un bandeau résume les messages trafic de ses lignes :
« 2 perturbations en cours » (orange, rouge si une ligne est interrompue) ou
« 1 information trafic » (bleu). Un clic le déplie ; l'état déplié reste
propre à l'écran et n'est jamais écrit dans la configuration.
