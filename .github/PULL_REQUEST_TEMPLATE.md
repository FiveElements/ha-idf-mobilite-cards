<!--
Merci pour la contribution. Le guide complet est dans CONTRIBUTING.md ;
ce qui suit en est la version courte, à remplir.
-->

## Ce que ça change

<!-- Et surtout *pourquoi*. Pour une correction, décrivez le symptôme qu'un
utilisateur voyait sur sa carte. -->

## Comment vous l'avez vérifié

<!-- Les tests ajoutés, ou ce que vous avez observé sur un tableau de bord
avec des données synthétiques. -->

## Portes

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build` — `dist/idf-mobilite-cards.js` se génère sans erreur

## Vérifications propres à ce dépôt

- [ ] **Aucun identifiant d'entité en dur** dans `src/` : une carte se
      configure par l'appareil de l'arrêt et résout son capteur par le registre.
- [ ] **Aucun appel de service** : les cartes sont en lecture seule.
- [ ] **Aucun HTML brut** : pas de `unsafeHTML`, pas d'`innerHTML`.
- [ ] **Aucune donnée personnelle** : arrêts centraux ou synthétiques
      uniquement, dans le code, les tests, les captures, la documentation
      et le message de commit.
- [ ] Les textes visibles sont en français et vivent dans
      `src/localize/fr.json`.

## Issues liées

<!-- Closes #… -->
