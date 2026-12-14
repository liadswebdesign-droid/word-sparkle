// Emulator tests (npm run test:rules): the database rules and lib/live.js against the local Firebase emulators.
// Kept apart from `npm test` (vite.config.js includes src/** only) so CI without Java still passes.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.js'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    silent: false, // the client test prints its measured presence latency
  },
});
