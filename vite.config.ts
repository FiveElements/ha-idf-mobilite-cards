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
    rolldownOptions: { external: [] },
    target: 'es2021',
    minify: 'oxc',
    emptyOutDir: true,
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
  },
});
