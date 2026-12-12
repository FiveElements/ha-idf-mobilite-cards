# Prochain passage

`custom:idf-mobilite-next-card` — une tuile compacte : le pictogramme de la
ligne, le nom de l'arrêt, et les prochains passages. Une icône d'alerte
apparaît si la ligne du premier passage a un message trafic.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | appareil | — | L'arrêt (un seul) |
| `entity` | identifiant | — | Surcharge : capteur « Prochain départ » explicite |
| `name` | texte | nom de l'arrêt | Nom affiché |
| `line` | texte | — | Indice de ligne (« 14 », « T3a », « B » ou « RER B ») ; vide : toutes |
| `destination` | texte | — | Ne garde que les destinations qui contiennent ce texte |
| `count` | 1 à 4 | `2` | Passages affichés |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |

## Exemple

```yaml
type: custom:idf-mobilite-next-card
device_id: 0123456789abcdef0123456789abcdef
name: Vers la gare
line: "14"
destination: Olympiades
count: 2
```

La tuile occupe une demi-largeur dans une vue en sections.
