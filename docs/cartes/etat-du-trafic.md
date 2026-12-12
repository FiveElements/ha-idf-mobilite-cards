# État du trafic

`custom:idf-mobilite-traffic-card` — une ligne par ligne desservie par vos
arrêts, sans doublon, triées métro, RER et train, tram, bus.

## Les quatre états

| État | Quand |
| --- | --- |
| **Trafic normal** | Aucun message sur la ligne |
| **Information** | Des messages, aucun de sévérité « perturbation » |
| **Trafic perturbé** | Au moins un message de sévérité « perturbation » |
| **Trafic interrompu** | Au moins un message dont l'effet est `NO_SERVICE` |

Un clic sur une ligne qui a des messages les déplie.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | appareil ou liste d'appareils | — | Les arrêts dont suivre les lignes |
| `entity` / `entities` | identifiant(s) | — | Surcharge : capteur(s) « Prochain départ » explicites |
| `title` | texte | « État du trafic » | Titre ; une chaîne vide le masque |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |
| `hide_normal` | booléen | `false` | Masque les lignes sans incident |

## Exemple

```yaml
type: custom:idf-mobilite-traffic-card
device_id:
  - 0123456789abcdef0123456789abcdef
theme: light
hide_normal: true
```

Avec `hide_normal`, la carte affiche « Aucun incident sur vos lignes » quand
tout roule.
