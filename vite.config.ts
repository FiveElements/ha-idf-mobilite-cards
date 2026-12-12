import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Le tag de publication est la seule version : release.yml le passe dans
  // CARDS_VERSION. Un build local annonce `dev`, jamais un numéro inventé.
  define: {
    IDF_CARDS_VERSION: JSON.stringify(process.env.CARDS_VERSION || 'dev'),
  },
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'idf-mobilite-cards.js',
    },
    // En mode librairie au format `es`, Vite ne retire ni les espaces ni les
    // commentaires (`minify` ne touche alors que la syntaxe) : la sortie de
    // rolldown est minifiée explicitement. Mesuré : 74 ko → 62 ko (les gabarits
    // css et html de Lit gardent leurs espaces, que rien ne peut retirer sans risque).
    rolldownOptions: { external: [], output: { minify: true } },
    // ES2022, comme `lib` dans tsconfig.json : `Object.hasOwn` et `.at()`
    // sont de l'ES2022, et rien ne les polyfille.
    target: 'es2022',
    minify: 'oxc',
    emptyOutDir: true,
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    // `npm test` mesure la couverture et échoue sous ces seuils : un pan de
    // rendu jamais exécuté (un mode de ligne, un état) ne passe plus en silence.
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text', 'json-summary'],
      thresholds: { lines: 98, branches: 93, functions: 98, statements: 97 },
    },
  },
});
