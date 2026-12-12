# État du trafic

`custom:idf-mobilite-traffic-card` — une ligne par ligne desservie par vos
arrêts, sans doublon, triées métro, RER et train, tram, bus.

## Les états

| État | Quand |
| --- | --- |
| **Trafic normal** | Aucun message sur la ligne |
| **Information** | Des messages, aucun de sévérité « perturbation » ; une panne d'ascenseur ou d'escalier mécanique en reste là |
| **Trafic perturbé** | Au moins un message de sévérité « perturbation » |
| **Trafic interrompu** | Une perturbation dont l'effet est `NO_SERVICE`, ou de catégorie `interrupted` |
| **Interruption partielle** | Interrompu, alors qu'un passage à venir de la ligne suivi en temps réel roule encore à l'un de vos arrêts (hors quai en échec) : l'interruption ne vise qu'un tronçon |
| **État inconnu** | Les messages de la ligne n'ont pas pu être récupérés, et aucun n'est en cache ; l'intégration publie un état nul ; ou la synchronisation de ses arrêts est désactivée sans relevé depuis plus de 20 minutes : la carte ne conclut pas « Trafic normal » |

Quand l'intégration publie elle-même l'état (`traffic_status`, contrat v1),
c'est le sien qui s'affiche, sauf un « interrompu » qu'aucun message de la
ligne n'interrompt au sens ci-dessus (une panne d'ascenseur, par exemple) :
l'état est alors déduit des messages.

Un message dont la fin de validité (`valid_until`) est passée ne compte plus
et ne s'affiche plus, même avant que l'intégration le retire.

Un clic sur une ligne qui a des messages les déplie : cinq au plus, puis
« Afficher les N autres messages », qui devient « Afficher moins ». Une ligne sans message n'est pas un
bouton.

Les lignes viennent de l'attribut `lines` du capteur ; s'il manque (version
ancienne de l'intégration, entité restaurée), la carte les retrouve dans les
départs.

## Arrêt introuvable ou indisponible

Un arrêt introuvable (*Arrêt introuvable : …*), dont les données sont
indisponibles (*« arrêt » : données PRIM indisponibles, ses lignes ne sont
pas affichées*) ou dont l'interrogation est suspendue (*« arrêt » :
interrogation suspendue…*) est signalé en tête de carte, comme un relevé
périmé (*Données de 09:52 : mise à jour en échec*). La carte ne conclut jamais
« Trafic normal » ni « Aucun incident sur vos lignes » à sa place : les
lignes des autres arrêts restent affichées, celles-là non.

Une synchronisation désactivée dans l'intégration n'est pas une panne : au
lieu d'une ligne par arrêt, un seul bandeau neutre en tête de carte dit
*Synchronisation désactivée : horaires et messages ne sont pas actualisés
(données de 07:58)*, et les lignes de ces arrêts restent affichées.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | appareil ou liste d'appareils | — | Les arrêts dont suivre les lignes |
| `entity` / `entities` | identifiant(s) | — | Capteur(s) « Prochain départ » explicites, utilisés seulement sans `device_id` |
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
tout roule. Une ligne dont l'état est inconnu n'est pas masquée.
