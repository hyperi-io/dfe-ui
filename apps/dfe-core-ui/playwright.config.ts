import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Same files as next dev. A name already set in the shell or CI stays; .env.local
// fills anything still unset, then .env fills the rest. loadEnvFile never overrides.
const configDir = path.dirname(__filename);
for (const name of ['.env.local', '.env']) {
  const file = path.join(configDir, name);
  if (fs.existsSync(file)) {
    process.loadEnvFile(file);
  }
}

/**
 * See https://playwright.dev/docs/test-configuration.
 *
 * A k8s run has no docker daemon to shell out to, so it excludes the two
 * specs tagged @docker-only (filebeatDataPath.spec.ts, promoteJsonField.spec.ts):
 * `npx playwright test --grep-invert @docker-only`.
 *
 * Expect and navigation budgets default to Playwright's own. The test budget
 * is longer, because every spec's beforeEach calls reset_all and that call
 * takes about 40s while sharing the test's clock. At 30s the hook is killed
 * while the engine is still resetting and still holding its write turn, so
 * the next test queues behind it and times out too. A deployment that answers
 * more slowly than the local docker stack raises the budgets by environment:
 *
 * - E2E_TEST_TIMEOUT_MS: each test, its beforeEach and afterEach included (120000).
 * - E2E_EXPECT_TIMEOUT_MS: each web-first assertion, toHaveURL included (5000).
 * - E2E_NAV_TIMEOUT_MS: each page.goto and waitForURL; 0 is no limit inside the
 *   test's own budget (0).
 */
const budgetMs = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(
      `${name} must be a whole number of milliseconds, not ${JSON.stringify(raw)}`,
    );
  }
  return value;
};

export default defineConfig({
  testDir: './e2e',
  // A `.test.ts` under e2e/ is a vitest test of the helpers.
  testMatch: '**/*.spec.ts',
  timeout: budgetMs('E2E_TEST_TIMEOUT_MS', 120_000),
  expect: { timeout: budgetMs('E2E_EXPECT_TIMEOUT_MS', 5_000) },
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retries hide flakes: a spec either passes or gets fixed. */
  retries: 0,
  /*
   * All e2e specs share one dfe-engine and call reset_all in hooks. Parallel
   * workers race on seed-static and leave the DB/UI in inconsistent state
   * (passes in isolation, hangs/timeouts when the folder runs together).
   */
  fullyParallel: false,
  workers: 1,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    // baseURL: 'http://localhost:3000',

    /* Keep a failed test's trace: with retries at 0, on-first-retry never records one. See https://playwright.dev/docs/trace-viewer */
    trace: 'retain-on-failure',

    navigationTimeout: budgetMs('E2E_NAV_TIMEOUT_MS', 0),

    // DFE serves edge TLS from a cluster CA regenerated on every rebuild.
    ignoreHTTPSErrors: true,
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // ignoreHTTPSErrors misses the top-level navigation Chromium blocks itself.
        launchOptions: { args: ['--ignore-certificate-errors'] },
      },
    },
  ],

  /* Run your local dev server before starting the tests */
  // webServer: {
  //   command: 'npm run start',
  //   url: 'http://localhost:3000',
  //   reuseExistingServer: !process.env.CI,
  // },
});
