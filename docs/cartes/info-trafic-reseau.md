# Info trafic réseau

`custom:idf-mobilite-network-card` — une vue d'ensemble de **toutes** les
lignes que vous suivez, chacune une seule fois, groupées par mode : métro,
RER, train, tramway, bus. La carte [État du trafic](etat-du-trafic.md), elle,
liste les lignes des arrêts que vous lui donnez.

![La carte Info trafic réseau : un résumé, les messages de tout le réseau et les lignes groupées par mode](../assets/info-trafic-reseau.svg)

*Illustration synthétique : lignes publiques, états et messages inventés.*

## Sans configuration

Sans `device_id` (ni `entity` / `entities`), la carte suit **tous les
arrêts** de l'intégration : elle cherche dans le registre de Home Assistant
chaque capteur « Prochain départ » d'Île-de-France Mobilités. Un arrêt ajouté
à l'intégration y apparaît de lui-même. Avec `device_id`, elle ne suit que
ces arrêts. Dans l'éditeur visuel, le champ des arrêts peut rester vide.

## Ce qui s'affiche

- **Un résumé** en tête : *Trafic normal sur les 6 lignes suivies*, ou
  *2 lignes perturbées* ; il dit aussi *1 ligne en état inconnu*,
  *1 arrêt sans données : ses lignes ne sont pas comptées* et *1 arrêt sans
  relevé récent* (synchronisation désactivée, sans relevé depuis plus de
  20 minutes).
- **Sur tout le réseau** : les messages de portée réseau (contrat v1,
  `scope`), une seule fois même s'ils sont publiés pour plusieurs arrêts.
- **Les lignes**, par mode puis par indice (« 2 » avant « 10 »). Une ligne
  desservie par plusieurs arrêts n'apparaît qu'une fois, avec l'état calculé
  sur les messages et les passages de **tous** ces arrêts : le même que sur
  la carte [État du trafic](etat-du-trafic.md). Un clic sur une ligne qui a
  des messages les déplie, sans doublon entre arrêts.

Les états sont ceux de la carte [État du trafic](etat-du-trafic.md#les-etats) :
*Trafic normal*, *Information*, *Trafic perturbé*, *Interruption partielle*,
*Trafic interrompu*, *État inconnu*.

Les lignes sont reconnues par leur identifiant : une ligne inconnue du
référentiel (sans identifiant) n'est pas listée, comme sur la carte État du
trafic.

## Arrêt introuvable ou indisponible

Un arrêt introuvable, indisponible, dont l'interrogation est suspendue ou
dont le relevé est périmé est signalé en tête, comme sur la carte
[État du trafic](etat-du-trafic.md#arret-introuvable-ou-indisponible). La
carte ne conclut jamais « Trafic normal » pour des lignes qu'elle ne voit
pas : le résumé compte les arrêts sans données. Une synchronisation
désactivée donne un seul bandeau neutre, comme sur la carte État du trafic.

Si l'intégration n'a aucun arrêt, la carte affiche *Aucun arrêt
Île-de-France Mobilités configuré*.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | liste d'appareils | tous les arrêts | Les arrêts à suivre ; vide, tous ceux de l'intégration |
| `entity` / `entities` | identifiant(s) | — | Capteur(s) « Prochain départ » explicites, utilisés seulement sans `device_id` |
| `title` | texte | « Info trafic » | Titre ; une chaîne vide le masque |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |
| `only_disrupted` | booléen | `false` | N'affiche que les lignes dont le trafic n'est pas normal ; une ligne d'état inconnu reste affichée |
| `show_messages` | booléen | `true` | Messages des lignes et section « Sur tout le réseau » |

## Exemple

```yaml
type: custom:idf-mobilite-network-card
theme: light
only_disrupted: true
```
