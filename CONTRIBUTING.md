# Contribuer à IDF Mobilités — Cartes

Merci de l'intérêt. Ce document dit comment travailler sur ce dépôt.

Le dépôt `ha-idf-mobilite-cards` distribue par HACS un greffon Lovelace pour
l'intégration sœur **Île-de-France Mobilités** (dépôt `ha-idf-mobilite`,
domaine Home Assistant `idf_mobilite`).

## 1. Les règles non négociables

Elles sont détaillées dans [`AGENTS.md`](AGENTS.md) et vérifiées par
`test/guards.test.ts` :

- **jamais d'identifiant d'entité en dur** dans `src/` : une carte se
  configure par l'appareil de l'arrêt ;
- **jamais d'appel de service** : les cartes sont en lecture seule ;
- **jamais de HTML brut** : tout passe par l'interpolation de Lit ;
- **aucune donnée personnelle** : arrêts centraux ou valeurs synthétiques
  uniquement, dans le code, les tests, les captures et les messages de commit.

## 2. Mettre en place l'environnement

Node **22 ou plus récent** (voir `.nvmrc`).

```bash
npm install
npm run lint && npm run typecheck && npm test && npm run build
```

Pour essayer le bundle dans Home Assistant : copiez
`dist/idf-mobilite-cards.js` dans `config/www/`, déclarez
`/local/idf-mobilite-cards.js` comme ressource de type module, et videz le
cache du navigateur.

## 3. Écrire un test

Les fixtures sont dans `test/fixtures/`. Prenez la forme des attributs dans
`test/fixtures/data.ts`, qui reproduit celle de l'intégration ; une fixture
qui répète l'hypothèse du code au lieu de la contredire ne prouve rien.

## 4. La documentation

Le site est construit par MkDocs Material (`mkdocs.yml`, `docs/`) et publié
sur GitHub Pages par `.github/workflows/docs.yml`.

```bash
pip install --require-hashes -r requirements_docs.txt
mkdocs serve
```

Les illustrations sont des SVG écrits à la main, jamais des captures d'une
instance réelle.

## 5. Messages de commit

En français, au format `type(portée): résumé` (`feat`, `fix`, `docs`,
`test`, `chore`…).
