# Prochain passage

`custom:idf-mobilite-next-card` — une tuile compacte : le pictogramme de la
ligne, le nom de l'arrêt, et les prochains passages. Une icône d'alerte
apparaît si la ligne du premier passage a un message trafic. Sans filtre de
ligne, les passages suivants peuvent être d'une autre ligne : chaque rangée
porte alors son propre pictogramme.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | appareil | — | L'arrêt (un seul ; d'une liste, seul le premier est suivi) |
| `entity` | identifiant | — | Capteur « Prochain départ » explicite, utilisé seulement sans `device_id` |
| `name` | texte | nom de l'arrêt | Nom affiché |
| `line` | texte | — | Indice de ligne (« 14 », « T3a », « B » ou « RER B ») ; vide : toutes |
| `destination` | texte | — | Ne garde que les destinations qui contiennent ce texte |
| `count` | 1 à 4 | `2` | Passages affichés |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |
| `show_leave` | booléen | `true` | Ligne « Partir dans 4 min » ; ne s'affiche que si l'intégration publie la marche jusqu'à l'arrêt |

## Exemple

```yaml
type: custom:idf-mobilite-next-card
device_id: 0123456789abcdef0123456789abcdef
name: Vers la gare
line: "14"
destination: Olympiades
count: 2
```

Comme le capteur de l'intégration, la tuile saute les passages supprimés :
son premier passage, son pictogramme et son icône d'alerte sont ceux d'un
départ qu'on peut prendre. Elle saute aussi les passages partis, manqués ou
non desservis, et ceux dont l'horaire est dépassé de plus d'une minute.

Un `device_id` en liste (copié d'une carte tableau, par exemple) est ramené à
son premier appareil. L'éditeur visuel, qui ne propose qu'un appareil, passe
alors en YAML avec un message plutôt que d'afficher un sélecteur vide.

## Partir à pied

Quand l'intégration publie l'heure de départ à pied conseillée (contrat v1,
`leave_at`), une ligne s'ajoute sous les passages : « Partir dans 4 min »,
puis « Partez maintenant ». Elle vise le premier passage affiché qu'on peut
encore attraper à pied ; si aucun ne l'est, rien ne s'affiche. Le décompte
se fait dans le navigateur, sans requête.

Une interrogation suspendue, une synchronisation désactivée ou des horaires
non actualisés sont signalés comme sur le [tableau des départs](tableau-des-departs.md#donnees-non-actualisees).

La tuile occupe une demi-largeur dans une vue en sections.
