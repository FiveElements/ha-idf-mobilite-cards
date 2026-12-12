# AGENTS.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

# Project

Cartes Lovelace pour l'intégration Home Assistant **Île-de-France Mobilités**
(dépôt `FiveElements/ha-idf-mobilite`, domaine `idf_mobilite`) : un tableau
des prochains départs, l'état du trafic par ligne et une tuile de prochain
passage, dans le style de la signalétique IDFM. Distribuées par HACS, un seul
fichier : `dist/idf-mobilite-cards.js`.

## Langue

**Tout ce que ce dépôt publie est rédigé en français** : commentaires, JSDoc,
noms de tests, messages de commit, documentation, gabarits d'issue. Les
identifiants de code restent en anglais. Le public visé est un usager
francilien qui installe ces cartes chez lui.

## Commandes

```bash
npm run lint        # oxlint src test  (typeAware activé)
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # vite build → dist/idf-mobilite-cards.js
npm run format      # prettier --write src test
```

Les quatre premières sont les portes : elles doivent toutes passer avant un
commit. La CI ajoute `npm audit --audit-level=high`.

Un seul fichier de test : `npx vitest run test/cards/board.test.ts`
Un seul cas : `npx vitest run test/cards/board.test.ts -t "bandeau"`
Couverture : `npx vitest run --coverage --coverage.include='src/**'`

Node 22 ou plus (`.nvmrc`). `dist/` est ignoré par git et reconstruit par la CI.

## Ce que le projet ne fera jamais

`test/guards.test.ts` rend ces règles **exécutables** : un test échoue si
l'une est enfreinte. Ce sont des vérifications de texte ; la garantie de
lecture seule, elle, vient du type (voir plus bas).

- **Jamais d'identifiant d'entité en dur.** Les identifiants dérivent du nom
  que l'utilisateur donne à son arrêt : ils sont propres à chaque
  installation. Une carte se configure avec l'**appareil** de l'arrêt et
  retrouve son capteur par le registre (voir « Architecture »).
- **Jamais d'appel de service.** Les cartes lisent `hass.states`,
  `hass.entities` et `hass.devices`, rien d'autre. Le type `HomeAssistant`
  de `src/core/ha-types.ts` ne déclare pas la méthode d'appel : un appel ne
  compile pas. Une carte ne déclenche **jamais** d'interrogation de l'API
  PRIM — le quota est géré par l'intégration.
- **Jamais de HTML brut.** Tout texte venu de l'intégration (destinations,
  missions, messages trafic) passe par l'interpolation de Lit, qui l'échappe.
  Pas de `unsafeHTML`, pas d'`innerHTML`. Les retours à la ligne des messages
  sont rendus par `white-space: pre-line`, jamais par un `<br>` fabriqué.
- **Aucune donnée personnelle** dans le code, les tests, la documentation ou
  les messages de commit. Un arrêt dit où quelqu'un habite ou travaille, et à
  quelle heure il part : les exemples n'emploient que des arrêts publics
  centraux (« Châtelet - Les Halles », « Gare de Lyon », « La Défense ») ou
  des valeurs synthétiques, et des identifiants inventés
  (`sensor.arret_demo_prochain_depart`).
- **Pas de capture d'une instance réelle dans la documentation.** Les
  illustrations sont des SVG écrits à la main (`docs/assets/`), avec un
  `<title>` et un `<desc>` qui disent qu'elles sont synthétiques.

## Architecture

### La résolution des arrêts

L'intégration crée un appareil par arrêt suivi, et sur cet appareil quatre
entités. La seule que lisent les cartes est le capteur **« Prochain départ »**
(`translation_key: next_departure`, `device_class: timestamp`) : il porte
tous les attributs (`departures`, `messages`, `lines`, `stop_name`,
`commune`…). La forme exacte est celle de `test/fixtures/data.ts`, relevée
dans `sensor.py` et `parser.py` de l'intégration.

`src/core/resolve.ts` traduit la configuration en arrêts :

- `device_id` (une chaîne, ou une liste pour le tableau et le trafic) :
  le capteur est cherché dans `hass.entities` par `device_id`,
  `platform === 'idf_mobilite'` et `translation_key === 'next_departure'` ;
- `entity` / `entities` : identifiants explicites, pour une configuration
  YAML. Ils ne servent que **sans** `device_id` : dès qu'un appareil est
  renseigné, il prime et ils sont ignorés. L'éditeur visuel ne montre que
  l'appareil ; une surcharge oubliée qui passerait devant rendrait le
  sélecteur sans effet, sans rien qui dise pourquoi.

La table appareil → capteur est calculée une fois par **référence** de
`hass.entities` (`WeakMap` dans `resolve.ts`) : Home Assistant remplace
l'objet quand le registre change. Ne la recalculez pas à chaque rendu.

La tuile ne suit qu'un arrêt : son `setConfig` ramène un `device_id` en liste
au premier, et son `getConfigForm` porte un `assertConfig` qui lève sur une
liste, pour que l'éditeur passe en YAML au lieu d'afficher un sélecteur vide.

**La résolution ne consulte jamais `hass.states`** : une entité inscrite au
registre mais pas encore chargée doit tomber en « indisponible », pas en
« introuvable ».

### Les trois états d'un arrêt

| état | sens | affichage |
|---|---|---|
| `missing` | aucun capteur pour cet appareil, ou identifiant explicite inconnu | « Arrêt introuvable » |
| `unavailable` | le capteur existe sans état exploitable | « Données PRIM indisponibles » |
| `ok` | les attributs sont là, éventuellement vides | la carte décide (« Aucun départ prévu ») |

Le capteur vaut `unknown` quand aucun départ n'est prévu : ce n'est **pas**
une absence tant que ses attributs sont publiés.

### Le socle

`src/core/base-card.ts` (`IdfBaseCard`) porte tout ce qui est commun :
validation de `setConfig`, résolution, thème (`dark` par défaut, une valeur
inconnue y retombe), en-tête et horloge, état déplié des messages,
`shouldUpdate` (on ne repeint que si un capteur suivi, le registre,
`hass.locale`, `hass.config` — qui fixent le fuseau —, la configuration ou
la minuterie a changé) et le **`try`/`catch` autour du
rendu** : Lit laisse la racine d'ombre vide quand `render` lève, et une carte
disparaîtrait sans un mot. Ne le retirez pas.

Une carte (`src/cards/<nom>.ts`) ne fournit que `defaults()`, éventuellement
`defaultTitle()`, `renderBody(ctx)` et ses statiques (`getConfigForm`,
`getStubConfig`). Ajouter une carte : un fichier dans `src/cards/`, un dans
`test/cards/`, une ligne `defineCard` dans `src/index.ts`, ses chaînes dans
`src/localize/fr.json`.

### Le temps

Le compte à rebours dépend de `Date.now()` : le socle pose une minuterie
**calée sur le changement de minute** (un `setTimeout` jusqu'à la minute
suivante, puis un intervalle de **15 s**, `TICK_MS`) et repeint au retour
d'un onglet masqué. **Pas de
`setInterval` dans une carte** (une garde le vérifie).

`hass.locale.time_zone` vaut `'local'` ou `'server'`, jamais un identifiant
IANA : `resolveTimeZone` (`src/core/time.ts`) le traduit et vérifie le
résultat avant de le donner à `Intl`.

Règles d'affichage (`timeLabel`) : un statut (`cancelled`, `departed`,
`missed`, `notExpected`) remplace l'horaire ; « À quai » si `at_stop` ou
`arrived` ; « À l'approche » pour -1 ≤ m ≤ 0 ; minutes sous 60 min, heure
au-delà ; italique atténué si `realtime` est faux, « À l'approche » compris.

Un passage dépassé de plus d'une minute (m < -1, `isGone`) est **retiré** du
tableau et de la tuile (`upcoming`) : l'intégration ne les purge qu'à son
rafraîchissement. La tuile saute aussi les passages qui ne roulent pas
(`isRunning` : supprimé, parti, manqué, non desservi), comme le capteur saute
les supprimés.

La carte trafic signale un arrêt `missing` ou `unavailable` en tête et ne
conclut jamais « Trafic normal » ni « Aucun incident » à sa place. Sans
attribut `lines`, elle reconstruit les lignes depuis `departures`.

### Le style IDFM

`src/core/ui/parts.ts` fabrique les pictogrammes : mode en carré bleu nuit
`#141b4d` (rond pour le métro) ; indice rond (métro), carré arrondi
(RER, train), blanc à barres colorées (tram), rectangle (bus). Les couleurs de
la signalétique sont écrites en dur dans `src/core/ui/styles.ts` — c'est
l'objet des thèmes `dark` et `light` ; le thème `ha` ne lit que les
variables CSS de Home Assistant.

**La couleur de ligne vient du serveur** et c'est la seule valeur qui atteint
un attribut `style` : elle passe toujours par `safeColor` (`src/core/color.ts`),
qui n'admet que l'hexadécimal strict.

**Aucun guillemet oblique dans `styles.ts`**, commentaires compris : le
fichier est un gabarit `css`, et un guillemet oblique le fermerait.

Méfiez-vous des noms de classe génériques : la classe de l'en-tête d'arrêt
s'appelait `stop`, comme le statut « interrompu » du bandeau, qui héritait
alors de sa mise en page flex.

### Les attributs ne sont typés nulle part

`src/core/parse.ts` relit chaque attribut avec un repli. Un élément de liste
qui n'est pas un objet est écarté, un champ absent prend sa valeur neutre. Une
carte ne lit jamais `entity.attributes` directement.

## Pièges de la chaîne d'outils

- **`lib: ES2022` dans `tsconfig.json` est délibéré** : rien ne polyfille
  `toSorted` ou `findLast` dans un navigateur ancien. Trier une copie avec
  `sort` et une désactivation de lint justifiée en français.
- **Ne jamais élargir un réglage de compilateur pour faire passer une règle
  de lint.** Corrigez le code, ou posez un `oxlint-disable-next-line` avec
  une justification en français.
- **Le bundle ne doit jamais être vide** : `release.yml` vérifie qu'il existe
  et qu'il contient les trois balises.
- **Le tag est la seule version.** `VERSION` (`src/index.ts`) vient de
  `IDF_CARDS_VERSION`, injecté par `define` (`vite.config.ts`) depuis la
  variable `CARDS_VERSION` ; hors publication il vaut `dev`. Le champ
  `version` de `package.json` n'est lu par rien.
- **Publier** : `git tag vX.Y.Z && git push origin vX.Y.Z` sur un commit de
  `main`. `release.yml` refuse un tag hors de ce format, hors de `main`, ou
  dont les vérifications exigées (`build`, `hacs`,
  `Analyse (javascript-typescript)`, `Analyse (actions)`) ne sont pas
  vertes ; le checkout ne garde pas le jeton (`persist-credentials: false`).
- **Dependabot** : la fusion automatique n'est armée que si l'auteur de la
  demande **et** l'acteur de l'évènement sont Dependabot, et jamais pour une
  montée majeure.
- Zéro dépendance d'exécution hors `lit`, empaquetée dans le bundle. `lit`
  reste en `dependencies` pour que `npm audit --omit=dev` la scanne.

## Tests

`test/fixtures/hass.ts` fabrique un `hass` synthétique (appareils
`dev_chatelet`, `dev_gare_de_lyon`, `dev_defense`, `dev_vide`) ;
`test/fixtures/data.ts` fabrique départs, messages et lignes dans la forme
publiée par l'intégration ; `test/fixtures/mount.ts` monte une carte à l'heure
fixe `NOW` (seule `Date` est simulée, sauf demande contraire).

Un test qui n'assère qu'une **absence** passe aussi quand le rendu est cassé :
appariez-le toujours à une assertion positive.
