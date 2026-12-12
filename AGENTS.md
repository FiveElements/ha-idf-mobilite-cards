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
des prochains départs, l'état du trafic par ligne, une tuile de prochain
passage, une carte « Partir maintenant », une vue d'ensemble du trafic du réseau suivi et une carte de collecte et de quota PRIM, dans le style de la signalétique IDFM. Distribuées par HACS, un seul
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
npm test            # vitest run --coverage (seuils dans vite.config.ts)
npm run build       # vite build → dist/idf-mobilite-cards.js
npm run format      # prettier --write src test
```

Les quatre premières sont les portes : elles doivent toutes passer avant un
commit. `npm test` échoue sous les seuils de couverture de `vite.config.ts`
(lignes 98 %, branches 93 %, fonctions 98 %, instructions 97 %). La CI ajoute
`npm audit --audit-level=high`, et installe toujours avec
`npm ci --ignore-scripts` : aucune dépendance n'a besoin d'un script
d'installation.

Un seul fichier de test : `npx vitest run test/cards/board.test.ts`
Un seul cas : `npx vitest run test/cards/board.test.ts -t "bandeau"`
Sans couverture : `npx vitest run`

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
dans `sensor.py` et `parser.py` de l'intégration. Seule exception : la carte
collecte lit aussi les capteurs de l'appareil « API PRIM » (voir « La carte
collecte et l'appareil API PRIM »).

### Le contrat d'attributs

L'intégration versionne ses attributs (`contract_version`, 1 aujourd'hui) et
n'y fait que des **ajouts**. Les clés du contrat v1 sont lues **en option** :
absentes (intégration v0.1), la carte retombe sur sa propre logique.

| clé v1 | lue par | repli sans elle |
|---|---|---|
| `departures[].running` | `isRunning` (`time.ts`) | les statuts `cancelled`, `departed`, `missed`, `notExpected` |
| `departures[].leave_at` | `leaveLabel` (`time.ts`), `leaveChip` (`parts.ts`), carte « Partir maintenant » (`reachable`, `leave.ts`) | rien d'affiché ; « Trajet à pied non configuré » sans `walk` |
| `walk` (`minutes`, `distance_m`, `margin`, `warn_before`) | en-tête d'arrêt du tableau et de « Partir maintenant » ; `warn_before` : seuil d'alerte de « Partir maintenant » | rien d'affiché ; seuil de 5 min (`WARN_BEFORE`). Un objet publié sans valeur utilisable reste un objet (`minutes: null`) après `parse.ts` ; seul un attribut absent ou nul donne `null` |
| `traffic_status` (arrêt) et `lines[].traffic_status` | `stopStatus`, `lineStatus` (`traffic.ts`) ; la tuile cherche la ligne dans `lines` | déduit des messages ; aussi pour un `stop` qu'aucun message n'interrompt. Publié `null` (v0.5.4) : « État inconnu » (`unknown`), pas un repli |
| `messages[].category`, `scope` | `trafficStatus`, `messageList` | effet `NO_SERVICE` et sévérité |
| `polling` | `stateNotices` (socle) | interrogation supposée active |
| `interest`, `interest_reason`, `poll_interval`, `freshness`, `data_age`, `next_poll` (v0.4.0) | `collect` de `parseStop`, carte collecte | « Données de collecte non disponibles… » |
| `sync_mode` (`off`, `on`, `timed`), `sync_until` (v0.5.0) | `collect.sync` de `parseStop`, `syncLabel` (`collect.ts`) ; `sync_mode` seul : `syncOff` (`departures.ts`), lu par `syncNotice` (socle), `showsStale`, `paused` et `pollingSuspended` | pas de ligne de synchronisation ni de bandeau « Synchronisation désactivée » ; un mode inconnu est ignoré |
| `system_polling` (booléen, v0.5.4) | `systemPolling` de `parseStop`, « à la demande » de la carte collecte | le niveau `manual` |

`traffic_status` accepte nos clés (`ok`, `info`, `warn`, `stop`) et celles
du capteur « État du trafic » de l'intégration (`normal`, `disrupted`…),
ramenées aux nôtres ; `null` (et `unknown`) donne `unknown`, « État inconnu » :
un `null` n'est **pas** une clé absente. Toute autre valeur est ignorée. Une clé v1 absente reste
**absente** après `parse.ts` (pas `undefined`) : un objet v0.1 garde sa forme.
`test/contract.test.ts` monte chaque carte sur une forme v0.1 et une
forme v1 (`test/fixtures/contract.ts`, « Gare Démo », lignes C09001 à
C09003) et vérifie que la v1 garde toutes les clés de la v0.1. Un
`contract_version` supérieur à 1 rend quand même, avec un avertissement
unique en console.

### Les erreurs et les données périmées

`errors` porte `<quai>: <erreur>` (un identifiant de quai contient des
deux-points) et `<ligne>: <erreur>` (jamais de deux-points). Un quai en
échec, ou un `last_update` de plus de 20 min (`STALE_AFTER_MS`), donne un
bandeau « Données de HH:MM : mise à jour en échec » (« Données du JJ/MM à
HH:MM » pour un relevé d'un autre jour, `otherDay` de `time.ts`, comme le
bandeau de synchronisation et « bloqué jusqu'au ») et des horaires en style
théorique ; une ligne en échec sans message en cache est « État inconnu »,
jamais « Trafic normal ». **Le texte brut d'une erreur n'est jamais affiché.**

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

La tuile et la carte « Partir maintenant » ne suivent qu'un arrêt : leur
`setConfig` ramène un `device_id` en liste au premier, et leur
`getConfigForm` porte un `assertConfig` qui lève sur une liste, pour que
l'éditeur passe en YAML au lieu d'afficher un sélecteur vide. Le tableau, la
carte trafic et la carte réseau font l'inverse (`assertDeviceList`) : leur
sélecteur multiple lève une `TypeError` sur une chaîne.

Le sélecteur d'arrêt (`deviceField`, `editor.ts`) ne propose que les
appareils qui portent un capteur d'énumération de l'intégration
(`entity: { integration, domain: 'sensor', device_class: 'enum' }`) : les
appareils d'arrêt en ont depuis la v0.2, l'appareil « API PRIM » jamais. Un
filtre sur `timestamp` ne suffit pas : depuis la v0.5, l'appareil API porte
aussi un capteur horodaté (fin de synchronisation). Le sélecteur
`api_device_id` de la collecte garde le seul filtre d'intégration : aucun
capteur de quota n'a de `device_class`, et les entités propres à l'appareil
API (sélecteur, bouton, nombre) n'existent que depuis la v0.5.

La carte « Info trafic réseau » (`idf-mobilite-network-card`) est la seule
dont l'arrêt est facultatif : elle redéfinit `resolve` du socle pour appeler
`resolveStops(hass, config, { discover: true })`, qui, sans `device_id` ni
`entity`/`entities`, prend tous les appareils de la table appareil →
capteur (même `WeakMap`, jamais d'identifiant en dur). Sans l'option, une
configuration vide ne donne aucun arrêt (« Choisissez un arrêt… »).

Un identifiant explicite (`entity`, `entities`) doit désigner un capteur
« Prochain départ » : le registre le dit (`translation_key`), sinon ses
attributs (`idf_mobilite` ou `departures`). Un autre capteur de l'appareil
est « introuvable », pas « Aucun départ prévu ».

**La résolution ne consulte jamais `hass.states`** : une entité inscrite au
registre mais pas encore chargée doit tomber en « indisponible », pas en
« introuvable ».

### Les trois états d'un arrêt

| état | sens | affichage |
|---|---|---|
| `missing` | aucun capteur pour cet appareil, ou identifiant explicite inconnu ou d'un autre capteur | « Arrêt introuvable » |
| `unavailable` | le capteur existe sans état exploitable | « Données PRIM indisponibles » ; « Chargement… » la première minute (`LOADING_MS`) si le capteur n'est pas encore dans `hass.states` (`pending`) |
| `ok` | les attributs sont là, éventuellement vides | la carte décide (« Aucun départ prévu ») |

Le capteur vaut `unknown` quand aucun départ n'est prévu : ce n'est **pas**
une absence tant que ses attributs sont publiés.

### La carte collecte et l'appareil API PRIM

`src/cards/collect.ts` (`idf-mobilite-collect-card`) est la seule carte qui
lit autre chose que le capteur « Prochain départ » : les capteurs de
l'appareil de service « API PRIM » de l'entrée (intégration v0.4.0),
`quota_<api>` (un par famille d'API dont le capteur est activé :
`stop_monitoring`, et `navitia` ou `disruptions_bulk` si l'utilisateur les
active), `requests_today` et `requests_saved_today`.

- **Résolution** (`resolveApi`, `resolve.ts`) : par le registre seulement,
  comme les arrêts. Les capteurs sont trouvés dans `hass.entities`
  (`platform`, `translation_key`, `device_id`), l'appareil par
  `api_device_id` s'il est renseigné, sinon parmi `hass.devices` par une
  entrée de configuration (`config_entries`) partagée avec un arrêt
  configuré. Index par référence de `hass.entities` (`WeakMap`). Jamais
  `hass.states` : un capteur désactivé est absent du registre, donc de la
  carte, sans erreur.
- **Lecture** : état et attributs dans `hass.states`, relus par `parseQuota`
  et `parseRequests` (`parse.ts`), jamais directement par la carte.
- **Repeint** : `shouldUpdate` du socle ne suit que les capteurs d'arrêt ;
  la carte le surcharge pour suivre aussi ceux de l'appareil API.
- Les clés de collecte d'un arrêt sont relues par `parseStop` dans
  `collect`, absent sans `interest` : « Données de collecte non disponibles :
  mettez l'intégration à jour ». Un `interest` ou une `freshness` inconnus
  sont ignorés, une `interest_reason` inconnue s'écrit « Autre raison ».
- Le niveau `manual` (interrogation automatique désactivée) n'est pas une
  erreur : une phrase sobre, jamais le bandeau « Interrogation suspendue ».
- « À la demande » (`onDemand`) : `sync` publié, mode autre que `off`, et
  `system_polling === false` s'il est publié, sinon niveau `manual`. `polling`
  ne suffit pas : il est faux aussi pour un arrêt simplement en sommeil.
- Sans arrêt mais avec `api_device_id` (et `show_quota`), la carte montre le
  quota seul : elle surcharge `rendersWithoutStop` du socle, faux par défaut.
- L'âge des données passe en jours au-delà de 24 h (« il y a 2 j »).
- La jauge de quota est un SVG dont la largeur passe par l'attribut `width`
  d'un `rect` : aucune valeur n'atteint un attribut `style`. Elle porte
  `role="meter"` et `aria-valuenow`, `-min`, `-max`, `-valuetext` ; sous
  10 % restant (`QUOTA_LOW`), elle passe en rouge, doublé de « quota bas ».
  Un contour en `--idf-muted` dessine sa piste, invisible sinon sur le fond.
- Le nom d'un arrêt est un `h3`, comme le titre du quota. La pastille de
  niveau suit une échelle **neutre** en `--idf-info` : pleine (chaud), à
  moitié pleine (tiède), vide (froid), cercle gris (pause) ; jamais le rouge
  ni l'orange d'une alerte.

### Le socle

`src/core/base-card.ts` (`IdfBaseCard`) porte tout ce qui est commun :
validation de `setConfig`, résolution, thème (`dark` par défaut, une valeur
inconnue y retombe), en-tête et horloge, état déplié des messages,
`shouldUpdate` (on ne repeint que si un capteur suivi, le registre,
`hass.locale`, `hass.config` — qui fixent le fuseau —, la configuration ou
la minuterie a changé) et le **`try`/`catch` autour du
rendu** : Lit laisse la racine d'ombre vide quand `render` lève, et une carte
disparaîtrait sans un mot. Ne le retirez pas.

Le socle pose aussi `lang="fr"` sur `ha-card` (le catalogue n'existe qu'en
français), ne rend un `<h2>` que s'il y a un titre, rend une carte vide de la
hauteur de `getCardSize()` tant que `hass` manque, et tient une zone
`aria-live` qui lit l'état du trafic de chaque arrêt quand il change (jamais
les horaires). `stateNotices` fabrique les bandeaux « Interrogation
suspendue » et « mise à jour en échec », communs aux cartes. Un arrêt dont
la synchronisation est désactivée (`sync_mode: off`, `syncOff` dans
`departures.ts`) n'a ni l'un ni l'autre pour un relevé seulement ancien (un
quai en échec reste signalé, `showsStale`) : `syncNotice` pose à la place
**un seul** bandeau neutre par carte (classe `state sync-off`, pastille
`--idf-info`), « Synchronisation désactivée : horaires et messages ne sont
pas actualisés (données de HH:MM) », à l'heure du plus ancien relevé des
arrêts concernés. Tableau, tuile, trafic, réseau et « Partir maintenant »
l'appellent ; la carte collecte non. Sans `sync_mode` (intégration < v0.5),
ou en `on` / `timed`, rien ne change. Sous l'un ou l'autre bandeau
(`paused`), « Aucun départ prévu » ne s'affiche pas.

Les options par défaut d'une carte vivent dans une constante
(`BOARD_DEFAULTS`, `NEXT_DEFAULTS`, `TRAFFIC_DEFAULTS`, `NETWORK_DEFAULTS`, `COLLECT_DEFAULTS`…) lue par `defaults()`
**et** par `getConfigForm` : chaque champ porte `default`, que `ha-form`
affiche ; sans lui, un interrupteur activé par défaut paraît éteint.

Une carte (`src/cards/<nom>.ts`) ne fournit que `defaults()`, éventuellement
`defaultTitle()`, `renderBody(ctx)` et ses statiques (`getConfigForm`,
`getStubConfig`). Ajouter une carte : un fichier dans `src/cards/`, un dans
`test/cards/`, une ligne `defineCard` dans `src/index.ts`, ses chaînes dans
`src/localize/fr.json`.

### Le temps

Le compte à rebours dépend de `Date.now()` : le socle pose un `setTimeout`
vers le **prochain quart de minute de l'heure murale** (`msToNextTick`,
`TICK_MS` = 15 s), **recalculé à chaque tour** : un intervalle fixe se
décalait après une mise en veille. Il repeint aussi au retour d'un onglet
masqué. **Pas de minuterie dans une carte** (une garde le vérifie).

`hass.locale.time_zone` vaut `'local'` ou `'server'`, jamais un identifiant
IANA : `resolveTimeZone` (`src/core/time.ts`) le traduit et vérifie le
résultat avant de le donner à `Intl`.

Règles d'affichage (`timeLabel`) : un statut (`cancelled`, `departed`,
`missed`, `notExpected`) remplace l'horaire, comme `running: false` (« Non
desservi ») ; « À quai » si `at_stop` ou `arrived` ; « À l'approche » pour
-1 ≤ m ≤ 0 ; minutes sous 60 min, heure au-delà ; italique atténué si
`realtime` est faux, « À l'approche » compris. La pastille de retard ne
s'affiche qu'à côté de minutes ou d'une heure, jamais d'un passage qui ne
roule pas. Ce que l'apparence seule dit (théorique, retard, voie, horaire
inconnu) est doublé d'un texte `.sr-only`.

Un passage dépassé de plus d'une minute (m < -1, `isGone`) est **retiré** du
tableau et de la tuile (`upcoming`) : l'intégration ne les purge qu'à son
rafraîchissement. La tuile saute aussi les passages qui ne roulent pas
(`isRunning` : `running` publié, sinon supprimé, parti, manqué, non
desservi), comme le capteur saute les supprimés. Le tableau groupé regroupe
par `line_id`, sinon `line_ref` (deux lignes inconnues ne fusionnent pas), et
garde au moins un passage qui roule par rangée.

De même, un message dont `valid_until` est passé (`isExpired`, `time.ts`) ne
compte plus : `currentMessages(messages, now)` (`traffic.ts`) l'écarte de
`trafficStatus` (avec `now`), `stopStatus`, `lineStatus`, du bandeau du
tableau et des cartes trafic et réseau (`collectLines`).

L'état d'une ligne (`lineStatus`) : `traffic_status` publié, sinon déduit des
messages. Interrompu : catégorie `interrupted`, ou `NO_SERVICE` **sur une
perturbation** (l'intégration rétrograde en information les pannes
d'ascenseur en gardant `NO_SERVICE`). Un `stop` publié qu'aucun message
n'interrompt selon cette règle est écarté (l'intégration publie `stop` pour
tout `NO_SERVICE`). Interrompu alors qu'un passage temps réel de la ligne
roule encore, non dépassé à `now` et hors quai en échec : « Interruption
partielle ». `stopStatus(data, now)` applique la même règle à chaque ligne
visée (bandeau du tableau et zone `aria-live`). Un arrêt
« normal » avec une ligne en échec dans `errors` est « État inconnu ».
Un « normal » que rien ne vérifie l'est aussi : synchronisation désactivée
**et** `last_update` nul ou de plus de 20 min (`trafficUnverified`,
`departures.ts`). `stopStatus` le lit dans l'arrêt ; `lineStatus` le reçoit
(`unverified`) : tuile et « Partir maintenant » pour leur arrêt, cartes
trafic et réseau quand aucun arrêt fiable ne dessert la ligne
(`collectLines(...).verified`). Un état non normal reste affiché.

La carte trafic signale un arrêt `missing` ou `unavailable` (et un relevé
périmé, par `stateNotices`) en tête et ne conclut jamais « Trafic normal » ni
« Aucun incident » à sa place. Son `getCardSize` se calcule depuis `hass` et
la configuration (rangées et bandeaux), jamais d'un état écrit au rendu. Sans
attribut `lines`, elle reconstruit les lignes depuis `departures`.

La carte « Partir maintenant » (`idf-mobilite-leave-card`, `leave.ts`) vise le
premier passage qui roule, pas dépassé, dont `leave_at` n'est pas antérieur
au début de la minute courante (`reachable`) : « Partez maintenant » toute
cette minute, puis le passage suivant. Le décompte vient de `leaveLabel`
(minutes arrondies vers le **haut**, comme l'intégration dans `walk.py` et
comme la tuile : « Partez maintenant » une fois `leave_at` atteint). Alerte quand il est
inférieur ou égal à `walk.warn_before` (5 min sans lui) : bordure et texte
en `--idf-warn`, doublés d'un texte visible et fixe « Il est temps de
partir » avec l'icône `mdi:alert-circle` (`.lv-alert`) ; la pulsation
n'existe que sous `prefers-reduced-motion: no-preference`. Un passage visé
non actualisé (`staleDeparture`, la règle de `timeCell` : quai en échec ou
relevé de plus de 20 min, synchronisation désactivée comprise) n'est jamais
une alerte : compte à rebours, heure conseillée et passages suivants
concernés passent en classe `theoretical` (couleur du texte, italique),
doublés de « horaire non actualisé » en `.sr-only`. Sous 300 px de large, la
destination passe sur deux lignes et la voie sur sa propre ligne ; horaire
et heure de départ ne sont jamais coupés. Son `getCardSize` compte `count`,
le titre et les bandeaux (synchronisation, état de l'arrêt, état de la
ligne), depuis `hass` et la configuration. Sans `walk` ni aucun `leave_at`,
« Trajet à pied non configuré dans l'intégration » ; un `walk` publié sans
minutes donne « Temps de marche indisponible » (neutre), et les `leave_at`
publiés servent encore ; sinon, sans passage atteignable, « Aucun départ
atteignable ».
La carte réseau partage ses bandeaux et ses rangées avec la carte trafic
(`stopProblems`, `lineRow`, `hasBanner`, `collectLines` de `traffic.ts`). Elle
fusionne les lignes de tous les arrêts par `line_id` (une ligne sans
identifiant est écartée), calcule `lineStatus` sur la réunion des messages,
départs et erreurs de tous ses arrêts — le même état que la carte trafic —,
dédoublonne les messages (`id`, sinon titre et texte), et
trie par mode (`modeOf` : métro, RER, train, tram, bus, câble) puis par
indice naturel. Son résumé ne dit « Trafic normal » que si aucune ligne
n'est perturbée ni inconnue et que tous les arrêts sont lus ; sinon il
compte les arrêts sans données, et ceux en pause sans relevé récent
(« N arrêt sans relevé récent »). Les rangées d'un groupe forment une liste
(`ul.rows`, `role="list"`) ; les titres de groupe et « Sur tout le réseau »
sont des `h3` sous le titre de carte, des `h2` quand le titre est vide.
L'aide de son champ `device_id`, facultatif, dit « Vide : tous les arrêts de
l'intégration. ».

### Le style IDFM

`src/core/ui/parts.ts` fabrique les pictogrammes : mode en carré (rond pour
le métro), bleu nuit `#141b4d` en thème `light`, blanc en thème `dark` ;
indice rond (métro), carré arrondi (RER, train), blanc à barres colorées
(tram), rectangle (bus). `modeOf` est la seule table mode → classe, libellé
lu et pictogramme. L'indice perd son préfixe de réseau (`NETWORK_PREFIX` :
RER, Transilien, TER, Train) ; sans `text_color` valide, il s'écrit en noir
ou blanc selon la luminance du fond (`lineTextColor`).

Contrastes : les thèmes `light` et `ha` assombrissent `--idf-warn` et
`--idf-ok` ; le thème `ha` écrit temps et focus en `--primary-text-color`
(le bleu primaire ne fait pas 3:1 sur blanc) et mêle le rouge d'erreur à
cette couleur, pour tenir 4,5:1 sur une carte claire comme sombre. Un passage
trop juste à pied est atténué en couleur (`--idf-muted`), jamais en
opacité. `test/styles.test.ts` calcule ces ratios. « À quai » pulse en **opacité** (jamais
`visibility`, qui sortait le texte de l'arbre d'accessibilité), quatre fois.
`ha-card` est un conteneur (`container-type: inline-size`) : sous 420 px, le
tableau passe la destination sur deux lignes et garde un horaire par rangée ;
sous 300 px, « Partir maintenant » fait de même. Les couleurs de
la signalétique sont écrites en dur dans `src/core/ui/styles.ts` — c'est
l'objet des thèmes `dark` et `light` ; le thème `ha` lit les variables CSS
de Home Assistant, sauf les teintes de statut écrites en dur pour tenir le
contraste (`--idf-warn`, `--idf-ok`, le texte de `.delay`) et le rouge
d'erreur mêlé à la couleur du texte (`--idf-status`).

**La couleur de ligne vient du serveur** et c'est la seule valeur qui atteint
un attribut `style` : elle passe toujours par `safeColor` (`src/core/color.ts`),
qui n'admet que l'hexadécimal strict. Une garde refuse toute liaison `style`
ou `styleMap` hors de `parts.ts` et du squelette du socle.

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
  `sort` et une désactivation de lint justifiée en français. La cible du
  bundle (`build.target` dans `vite.config.ts`) est `es2022` elle aussi :
  `Object.hasOwn` et `.at()` en sont.
- **Ne jamais élargir un réglage de compilateur pour faire passer une règle
  de lint.** Corrigez le code, ou posez un `oxlint-disable-next-line` avec
  une justification en français.
- **Le bundle ne doit jamais être vide** : `validate.yml` et `release.yml`
  vérifient qu'il existe et qu'il contient la balise de chaque carte.
- **Le tag est la seule version.** `VERSION` (`src/index.ts`) vient de
  `IDF_CARDS_VERSION`, injecté par `define` (`vite.config.ts`) depuis la
  variable `CARDS_VERSION` ; hors publication il vaut `dev`. Le champ
  `version` de `package.json` n'est lu par rien.
- **Publier** : `git tag vX.Y.Z && git push origin vX.Y.Z` sur un commit de
  `main`. `release.yml` refuse un tag hors de ce format, hors de `main`, ou
  dont les vérifications exigées (`build`, `hacs`,
  `Analyse (javascript-typescript)`, `Analyse (actions)`, runs de GitHub
  Actions seulement) ne sont pas vertes ; le checkout ne garde pas le jeton
  (`persist-credentials: false`, comme dans tous les workflows). Le job
  `construction`, en lecture seule, fait ces vérifications, passe les portes,
  construit et vérifie le bundle ; le job `publication`, seul à pouvoir
  écrire, ne lance pas `npm` : il télécharge l'artefact, l'atteste
  (provenance) et publie, avec des notes qui suivent les catégories de
  `.github/release.yml`.
- **Documentation** : `docs.yml` construit le site (`mkdocs build --strict`)
  sur chaque demande de fusion et ne le déploie que depuis `main`. Son job
  s'appelle `docs` : `build` est réservé à `validate.yml`, qu'exige la règle.
- **Bundle minifié** : `rolldownOptions.output.minify` dans `vite.config.ts` ;
  en mode librairie, Vite seul ne retire pas les espaces.
- **Dependabot** : la fusion automatique n'est armée que si l'auteur de la
  demande **et** l'acteur de l'évènement sont Dependabot, et jamais pour une
  montée majeure ni pour `lit` (empaquetée dans le bundle). Une version n'est proposée que 5 jours après sa sortie
  (`cooldown`).
- Zéro dépendance d'exécution hors `lit`, empaquetée dans le bundle. `lit`
  reste en `dependencies` pour que `npm audit --omit=dev` la scanne.

## Tests

`test/fixtures/hass.ts` fabrique un `hass` synthétique (appareils
`dev_chatelet`, `dev_gare_de_lyon`, `dev_defense`, `dev_vide`, et les
appareils « API PRIM » `dev_api` et `dev_api_autre`, reliés aux arrêts par
leurs `config_entries`) ;
`test/fixtures/data.ts` fabrique départs, messages et lignes dans la forme
publiée par l'intégration ; `test/fixtures/mount.ts` monte une carte à l'heure
fixe `NOW` (seule `Date` est simulée, sauf demande contraire).
`test/fixtures/contract.ts` porte les formes v0.1 et v1 du contrat. Les
nouvelles données de test sont synthétiques (« Gare Démo », quai `900001`,
lignes `C09001`…).

Une assertion sur un compte à rebours compare le texte exact (`'3min'`),
jamais un chiffre isolé (`toContain('3')` passe avec « 13 »).

Un test qui n'assère qu'une **absence** passe aussi quand le rendu est cassé :
appariez-le toujours à une assertion positive.
