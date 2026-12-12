# IDF Mobilités — Cartes Lovelace pour Home Assistant
[![Version](https://img.shields.io/github/v/release/FiveElements/ha-idf-mobilite-cards?style=flat-square&label=version)](https://github.com/FiveElements/ha-idf-mobilite-cards/releases)
![Home Assistant 2026.12.2 minimum](https://img.shields.io/badge/Home%20Assistant-2026.12.2%2B-41BDF5?style=flat-square&logo=homeassistant&logoColor=white)
[![validate](https://img.shields.io/github/actions/workflow/status/FiveElements/ha-idf-mobilite-cards/validate.yml?branch=main&style=flat-square&label=validate)](https://github.com/FiveElements/ha-idf-mobilite-cards/actions/workflows/validate.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/FiveElements/ha-idf-mobilite-cards/codeql.yml?branch=main&style=flat-square&label=CodeQL)](https://github.com/FiveElements/ha-idf-mobilite-cards/actions/workflows/codeql.yml)
[![HACS](https://img.shields.io/github/actions/workflow/status/FiveElements/ha-idf-mobilite-cards/hacs.yml?branch=main&style=flat-square&label=HACS)](https://github.com/FiveElements/ha-idf-mobilite-cards/actions/workflows/hacs.yml)
[![Couverture des tests](https://img.shields.io/endpoint?url=https%3A%2F%2Ffiveelements.github.io%2Fha-idf-mobilite-cards%2Fcoverage.json&style=flat-square)](https://github.com/FiveElements/ha-idf-mobilite-cards/actions/workflows/docs.yml)
[![Dependabot](https://img.shields.io/badge/Dependabot-activ%C3%A9-025E8C?style=flat-square&logo=dependabot&logoColor=white)](https://github.com/FiveElements/ha-idf-mobilite-cards/blob/main/.github/dependabot.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/FiveElements/ha-idf-mobilite-cards/badge?style=flat-square)](https://scorecard.dev/viewer/?uri=github.com/FiveElements/ha-idf-mobilite-cards)
[![Licence](https://img.shields.io/github/license/FiveElements/ha-idf-mobilite-cards?style=flat-square&label=licence)](LICENSE)

[📖 Documentation](https://fiveelements.github.io/ha-idf-mobilite-cards/) · [🚆 Intégration Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite) · [🐛 Signaler un problème](https://github.com/FiveElements/ha-idf-mobilite-cards/issues/new/choose)

---

Des cartes Lovelace qui affichent, dans le style de la signalétique
**Île-de-France Mobilités**, les données temps réel publiées par
l'intégration **[Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite)** :

- 🚉 **[Prochains départs](https://fiveelements.github.io/ha-idf-mobilite-cards/cartes/tableau-des-departs/)** — le tableau d'un
  écran en station : pictogramme de ligne, destination, voie, minutes
  restantes, retard, lignes touchées par un message trafic, « partir dans »
  à pied ;
- 🚦 **[État du trafic](https://fiveelements.github.io/ha-idf-mobilite-cards/cartes/etat-du-trafic/)** — une ligne par
  ligne desservie : trafic normal, information, perturbé, interrompu ou
  état inconnu ;
- ⏱️ **[Prochain passage](https://fiveelements.github.io/ha-idf-mobilite-cards/cartes/prochain-passage/)** — une tuile
  compacte, filtrée sur une ligne ou une destination, avec l'heure à
  laquelle partir à pied ;
- 🚶 **[Partir maintenant](https://fiveelements.github.io/ha-idf-mobilite-cards/cartes/partir-maintenant/)** — un grand
  compte à rebours jusqu'à l'heure de partir à pied pour attraper le
  prochain passage, avec une alerte quand il est temps.
- 🗺️ **[Info trafic réseau](https://fiveelements.github.io/ha-idf-mobilite-cards/cartes/info-trafic-reseau/)** — toutes
  les lignes suivies, une seule fois chacune, groupées par mode, avec un
  résumé et les messages de tout le réseau ; sans configuration, elle suit
  tous les arrêts de l'intégration.
- 📊 **[Collecte et quota](https://fiveelements.github.io/ha-idf-mobilite-cards/cartes/collecte-et-quota/)** — le
  niveau de collecte de chaque arrêt (chaud, tiède, froid…), la fraîcheur
  de ses données et le quota PRIM du jour (intégration v0.4.0 ou plus).

Les cartes signalent des horaires qui ne sont plus actualisés (quai en échec,
relevé ancien) et une interrogation suspendue, plutôt que de les faire passer
pour du temps réel.

![Aperçu de trois des six cartes](docs/assets/apercu.svg)

*Illustration synthétique : arrêts publics, horaires inventés.*

> **Ces cartes nécessitent l'intégration [Île-de-France Mobilités](https://github.com/FiveElements/ha-idf-mobilite)**,
> qui interroge l'API PRIM et crée un appareil par arrêt suivi.

## Installation

Par HACS, en dépôt personnalisé :

1. HACS → ⋯ → **Dépôts personnalisés** ;
2. dépôt `https://github.com/FiveElements/ha-idf-mobilite-cards`, catégorie **Dashboard** ;
3. installez **IDF Mobilités — Cartes**, puis rechargez le navigateur.

## Configuration

Chaque carte se configure avec l'**appareil** de l'arrêt — jamais avec un
identifiant d'entité : la carte retrouve elle-même le capteur
« Prochain départ ». L'éditeur visuel propose tous les réglages.

```yaml
type: custom:idf-mobilite-board-card
device_id:
  - 0123456789abcdef0123456789abcdef   # l'appareil de l'arrêt
title: Départs
theme: dark
```

Les options de chaque carte sont décrites dans la
[documentation](https://fiveelements.github.io/ha-idf-mobilite-cards/).

## Ce que les cartes ne font pas

Elles **lisent** les capteurs de l'intégration et n'appellent aucun service :
aucune requête PRIM ne part d'un tableau de bord. Les données s'actualisent au
rythme de l'intégration ; seul le compte à rebours est recalculé dans le
navigateur, à chaque quart de minute de l'heure murale.

Elles lisent toutes les versions de l'intégration : les clés ajoutées par le
contrat d'attributs v1 (`contract_version`, `running`, `leave_at`,
`traffic_status`, `polling`, `walk`, `category`, `scope`) sont
facultatives, et la carte retombe sur sa propre logique quand elles manquent.

## Licence

MIT — voir [LICENSE](LICENSE).
