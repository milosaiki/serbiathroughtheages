import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    // `npm test` runs the unit specs and the e2e suite (which needs no database).
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
  },
});
