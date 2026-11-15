import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Vite's builtin list predates node:sqlite; without this the server suite
  // fails to load before a single assertion runs.
  ssr: { external: ['node:sqlite'] },
  plugins: [{
    // Vite's builtin list predates node:sqlite, so it tries to load it as a
    // file. Keep it external and let Node resolve its own module.
    name: 'node-sqlite-external',
    enforce: 'pre',
    resolveId(id: string) {
      if (id === 'node:sqlite' || id === 'sqlite') return { id: 'node:sqlite', external: true };
      return null;
    },
  }],
  test: {
    include: ['packages/**/*.test.ts', 'apps/server/**/*.test.ts', 'apps/web/**/*.test.ts'],
    testTimeout: 120_000,
    // A hook here *builds a world*: the spawn search, the first band, a login.
    // That is a couple of seconds alone and past vitest's 10 s default when two
    // server files share the machine — the flake that has been recorded in the
    // README since session 30 (`apps/server/test/player.test.ts`, session 39;
    // `climate.test.ts`, session 40). A hook is a piece of world-building, and
    // its stopwatch is this one, not a unit test's.
    hookTimeout: 120_000,
    // The reference deploy host is a 4-core SBC with 8 GB: two workers keep the
    // suite parallel without pushing the box into swap.
    pool: 'threads',
    poolOptions: { threads: { minThreads: 1, maxThreads: 2 } },
    // node:sqlite is a Node builtin the server uses directly; Vite would try to
    // resolve it as a package and fail the whole API suite.
    server: { deps: { external: ['node:sqlite'] } },
  },
});
