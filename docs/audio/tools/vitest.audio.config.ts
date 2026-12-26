import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');

/**
 * Dedicated config for the self-contained slice-01 audio controller tests.
 * It does not replace or modify the repository's root Vitest configuration.
 */
export default defineConfig({
  root: repoRoot,
  test: {
    environment: 'node',
    include: ['src/audio/slice/__tests__/**/*.test.ts'],
    restoreMocks: true,
  },
});
