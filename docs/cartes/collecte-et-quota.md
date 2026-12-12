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
| **Chaud**, **Tiède**, **Froid**, **Suspendu**, **À la demande** | `interest` | Le niveau de collecte ; la pastille de couleur est toujours doublée du texte |
| *Plage active*, *Présence*, *Habitude*… | `interest_reason` | Pourquoi l'arrêt a ce niveau ; une raison que la carte ne connaît pas s'écrit *Autre raison* |
| *relevé toutes les 2 min* | `poll_interval` | *pas de relevé périodique* quand l'intégration n'en prévoit pas |
| *À jour*, *Récent*, *Périmé*, *Repris au démarrage*, *Aucune donnée* | `freshness` | La fraîcheur du tableau de l'arrêt ; *Périmé* est mis en évidence |
| *il y a 3 min* | `last_update`, sinon `data_age` | L'âge des données, qui avance entre deux mises à jour |
| *prochain relevé à 10:01* | `next_poll` | L'heure du prochain relevé prévu |

Les libellés sont ceux du capteur « Niveau de collecte » de l'intégration.

### Interrogation automatique désactivée

Quand l'interrogation est désactivée dans les options système de l'entrée,
l'intégration ne relève plus les arrêts d'elle-même (niveau « À la demande »)
et une automatisation décide quand relever. La carte l'écrit sobrement :
*Interrogation automatique désactivée : l'arrêt n'est relevé qu'à la
demande.*, avec la fraîcheur et l'âge des données. Ce n'est pas une erreur :
pas de bandeau d'alerte.

## Quota PRIM du jour

Les capteurs de l'appareil **« API PRIM »** de l'intégration :

- **un quota par famille d'API** : restant / limite du jour, avec une jauge
  (lue par un lecteur d'écran comme *12 000 requêtes restantes sur 20 000*).
  Sous 10 % restant, la jauge passe en rouge et *quota bas* s'affiche ;
  *bloqué jusqu'à 14:30* quand PRIM refuse les requêtes jusqu'à cette heure.
  Les quotas Navitia et info trafic réseau sont désactivés par défaut dans
  l'intégration : un capteur désactivé n'apparaît simplement pas ;
- **les requêtes du jour** et la part **économisée** par la collecte
  intelligente : *1 234 requêtes aujourd'hui, 62 % économisées*.

La carte retrouve l'appareil « API PRIM » de la **même clé API** que les
arrêts choisis. Avec plusieurs clés API, `api_device_id` le désigne
explicitement. Faute d'appareil, la carte écrit *Appareil « API PRIM »
introuvable : quota non affiché*.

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
