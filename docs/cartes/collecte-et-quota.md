# Collecte et quota

`custom:idf-mobilite-collect-card` — à quel rythme l'intégration relève
chacun de vos arrêts (sa **collecte intelligente**), et ce qu'il reste du
**quota PRIM** du jour.

![La carte collecte et quota : deux arrêts et le quota du jour](../assets/collecte.svg)

*Illustration synthétique : « Gare Démo » et les valeurs affichées sont
inventées.*

La carte ne déclenche aucun relevé : comme les autres, elle lit ce que
l'intégration publie. Elle demande l'intégration **v0.4.0** ou plus récente ;
avec une version plus ancienne, chaque arrêt affiche *Données de collecte
non disponibles : mettez l'intégration à jour (v0.4.0 ou plus)*, et le quota
s'affiche quand même s'il est publié.

## Par arrêt

| Affiché | Vient de | Sens |
| --- | --- | --- |
| **Chaud**, **Tiède**, **Froid**, **Suspendu**, **À la demande** | `interest` | Le niveau de collecte, toujours écrit ; sa pastille bleue est pleine (chaud), à moitié pleine (tiède) ou vide (froid), grise en pause. Ce n'est pas une alerte : ni rouge ni orange |
| *Plage active*, *Présence*, *Habitude*… | `interest_reason` | Pourquoi l'arrêt a ce niveau ; une raison que la carte ne connaît pas s'écrit *Autre raison* |
| *relevé toutes les 2 min* | `poll_interval` | *pas de relevé périodique* quand l'intégration n'en prévoit pas |
| *À jour*, *Récent*, *Périmé*, *Repris au démarrage*, *Aucune donnée* | `freshness` | La fraîcheur du tableau de l'arrêt ; *Périmé* est mis en évidence |
| *il y a 3 min* | `last_update`, sinon `data_age` | L'âge des données, qui avance entre deux mises à jour ; en jours au-delà de 24 h (*il y a 2 j*) |
| *prochain relevé à 10:01* | `next_poll` | L'heure du prochain relevé prévu |
| *Synchronisation : permanente*, *jusqu'à 12:30*, *désactivée*… | `sync_mode`, `sync_until` (v0.5.0) | La synchronisation de l'arrêt ; voir plus bas |

Les libellés sont ceux du capteur « Niveau de collecte » de l'intégration.

### Interrogation automatique désactivée

Quand l'interrogation est désactivée dans les options système de l'entrée,
l'intégration ne relève plus les arrêts d'elle-même (niveau « À la demande »)
et une automatisation décide quand relever. La carte l'écrit sobrement :
*Interrogation automatique désactivée : l'arrêt n'est relevé qu'à la
demande.*, avec la fraîcheur et l'âge des données. Ce n'est pas une erreur :
pas de bandeau d'alerte.

### Synchronisation

Avec l'intégration **v0.5.0** ou plus récente, chaque arrêt porte une ligne
de synchronisation :

- *Synchronisation : permanente* (`sync_mode: on`) ;
- *Synchronisation : jusqu'à 12:30*, ou *jusqu'au 13/12 à 09:00* si la fin
  n'est pas aujourd'hui (`sync_mode: timed` et `sync_until`, dans le fuseau
  de Home Assistant) ; une fin déjà passée s'écrit *Synchronisation :
  expirée*, jamais une heure dépassée ;
- *Synchronisation : désactivée* (`sync_mode: off`) : l'intégration ne relève
  plus l'arrêt (niveau « Suspendu »). C'est une pause voulue, pas une
  erreur : cette ligne remplace la raison et l'intervalle, et *Périmé* n'est
  pas mis en évidence, puisque des données qui vieillissent sont attendues ;
- *Synchronisation : à la demande (relevés déclenchés par automatisation)*,
  ou *à la demande jusqu'à 12:30* : la synchronisation est active mais
  l'interrogation automatique est désactivée dans les options système de
  l'entrée (`system_polling: false`, intégration v0.5.4 ; avant, le niveau
  « À la demande ») ; l'intégration ne relève alors que sur demande. Un
  arrêt simplement en sommeil n'est pas « à la demande ». Cette ligne
  unique remplace *Interrogation automatique désactivée…*, qui semblerait la
  contredire.

Sans `sync_mode` (intégration plus ancienne), ou avec une valeur que la carte
ne connaît pas, la ligne n'apparaît pas.

La carte **ne propose aucun bouton** : la synchronisation se pilote par les
entités de l'appareil « API PRIM » de l'intégration (sélecteur de mode,
durée, bouton), que vous pouvez placer sur le même tableau de bord. Comme
toutes ces cartes, elle n'appelle jamais de service.

## Quota PRIM du jour

Les capteurs de l'appareil **« API PRIM »** de l'intégration :

- **un quota par famille d'API** : restant / limite du jour, avec une jauge
  au contour visible (lue par un lecteur d'écran comme *12 000 requêtes restantes sur 20 000*).
  Sous 10 % restant, la jauge passe en rouge et *quota bas* s'affiche ;
  *bloqué jusqu'à 14:30* (ou *jusqu'au 13/12 à 14:30*) quand PRIM refuse les
  requêtes jusqu'à cette heure.
  Les quotas Navitia et info trafic réseau sont désactivés par défaut dans
  l'intégration : un capteur désactivé n'apparaît simplement pas ;
- **les requêtes du jour** et la part **économisée** par la collecte
  intelligente : *1 234 requêtes aujourd'hui, 62 % économisées*.

La carte retrouve l'appareil « API PRIM » de la **même clé API** que les
arrêts choisis. Avec plusieurs clés API, `api_device_id` le désigne
explicitement. Faute d'appareil, la carte écrit *Appareil « API PRIM »
introuvable : quota non affiché*. Avec `api_device_id` et sans arrêt, la
carte n'affiche que le quota.

## Arrêt introuvable ou indisponible

Comme les autres cartes : *Arrêt introuvable : …*, *« arrêt » : Données PRIM
indisponibles*, ou *Chargement…* la première minute.

## Options

| Option | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `device_id` | liste d'appareils | — | Les arrêts dont afficher la collecte |
| `entity` / `entities` | identifiant(s) | — | Capteur(s) « Prochain départ » explicites, utilisés seulement sans `device_id` |
| `api_device_id` | appareil | celui de la clé API des arrêts | L'appareil « API PRIM » dont afficher le quota |
| `title` | texte | « Collecte PRIM » | Titre ; une chaîne vide le masque |
| `theme` | `dark` \| `light` \| `ha` | `dark` | Voir [Le style IDFM](../style-idfm.md) |
| `show_stops` | booléen | `true` | Affiche la collecte de chaque arrêt |
| `show_quota` | booléen | `true` | Affiche le quota et les requêtes du jour |

## Exemple

```yaml
type: custom:idf-mobilite-collect-card
device_id:
  - 0123456789abcdef0123456789abcdef
theme: light
```
