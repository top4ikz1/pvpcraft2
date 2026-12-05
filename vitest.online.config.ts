import { defineConfig } from 'vitest/config';

/** Online tests need a running server: BASE=http://127.0.0.1:8790 by default. */
export default defineConfig({
  test: {
    include: ['tests/online/**/*.test.ts'],
    testTimeout: 60_000,
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
