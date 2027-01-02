import { expect, test } from '@playwright/test';
import type { components } from '@repo/dfe-engine-types';

import { BASE_URL } from '@e2e/config/e2e.client';
import { engine } from '@e2e/config/engineApi.helpers';
import {
  JOURNEY_USER,
  callAsJourneyUser,
  prepareJourneyStack,
  shot,
} from '@e2e/config/journey.helpers';
import { ownedBy } from '@e2e/config/ownership';
import { loginAs } from '@e2e/config/login.helpers';
import { TAGS } from '@e2e/config/tags.constants';

import { sourcePath } from './sources.helpers';

prepareJourneyStack();

const owned = ownedBy(callAsJourneyUser);

// The Add From Catalogue drawer: counts against the API, then create two
// entries and read them back.
type Cat = {
  total_size: number;
  items: {
    name: string;
    intakes: string[];
    default_intake: string;
    runnable: boolean;
    runnable_reason?: string;
    runnable_intakes?: string[];
    has_schema: boolean;
    availability: string;
  }[];
};
const cat = (q: string) =>
  engine<Cat>('GET', `/api/v1/sources/catalogue?page_size=100&${q}`);

test.setTimeout(240_000);
test.use({ actionTimeout: 15_000 });
test.afterAll(owned.removeAll);

test(
  'catalogue drawer: filter, page, and what can be selected',
  { tag: [TAGS.core, TAGS.source] },
  async ({ page }) => {
    await loginAs(page, JOURNEY_USER);
    await page.goto(`${BASE_URL}/sources`);
    await page
      .getByRole('button', { name: 'Add from catalogue', exact: true })
      .click();
    const drawer = page.getByRole('dialog', { name: 'Add from catalogue' });
    const shown = drawer.getByText(/\d+ of \d+ entries shown/);
    const totalShown = async () =>
      Number(/of (\d+)/.exec(await shown.innerText())![1]);
    await expect(shown).toBeVisible({ timeout: 30_000 });
    await expect.poll(totalShown).toBe((await cat('')).total_size);
    await shot(page, '20-catalogue-open');

    // search
    const search = drawer.getByPlaceholder('Search by name or dataset');
    await search.fill('okta');
    await expect.poll(totalShown).toBe((await cat('search=okta')).total_size);
    await search.fill('');

    // tag filter
    await drawer.getByRole('button', { name: 'Cisco', exact: true }).click();
    await expect.poll(totalShown).toBe((await cat('tags=cisco')).total_size);
    await expect(drawer.getByText('Clear 1 Tags')).toBeVisible();
    await shot(page, '21-catalogue-cisco');

    // intake filter, on top of the tag
    await drawer.locator('.ant-select').last().click();
    await page
      .locator('.ant-select-dropdown:visible')
      .getByText('Pushed to the receiver', { exact: true })
      .click();
    await expect
      .poll(totalShown)
      .toBe((await cat('tags=cisco&intake=receiver')).total_size);
    await shot(page, '22-catalogue-cisco-receiver');
    await drawer.getByRole('button', { name: 'Clear 1 Tags' }).click();
    await drawer.locator('.ant-select-clear').click({ force: true });
    await expect.poll(totalShown).toBe((await cat('')).total_size);

    // paging: page 2 names equal the API's second ten
    const names = async () =>
      drawer
        .locator('.ant-table-tbody tr.ant-table-row')
        .evaluateAll((rows) =>
          rows.map(
            (r) =>
              (r.querySelector('td:nth-child(2)') as HTMLElement).innerText,
          ),
        );
    const page1 = await names();
    expect(page1).toHaveLength(10);
    await drawer.getByRole('listitem', { name: '2', exact: true }).click();
    await expect.poll(async () => (await names())[0]).not.toBe(page1[0]);
    const page2 = await names();
    expect(page2).toHaveLength(10);

    // A row can be selected when the API says one of its intakes can be created here.
    await search.fill('okta');
    const entries = (await cat('search=okta')).items;
    const rows = drawer.locator('.ant-table-tbody tr.ant-table-row');
    await expect(rows).toHaveCount(entries.length, { timeout: 30_000 });
    for (const entry of entries) {
      const box = rows
        .filter({ hasText: entry.name })
        .first()
        .getByRole('checkbox');
      // The engine refuses a fetcher source with no table schema.
      const usable = (
        entry.runnable ? entry.intakes : (entry.runnable_intakes ?? [])
      ).filter((intake) => entry.has_schema || intake !== 'fetcher');
      if (entry.availability !== 'missing_variant' && usable.length > 0) {
        await expect(box, entry.name).toBeEnabled();
      } else {
        await expect(box, entry.name).toBeDisabled({ timeout: 2_000 });
      }
    }
  },
);

// Entries that need a per-source app (fetcher, transform) run only on a Kafka
// deployment, and the engine says which ones a deployment can run. When it
// says neither of the two this journey picks, the journey skips with that
// reason. e2e/config/tags.constants.ts has no tag for Kafka-only.
test(
  'catalogue drawer: select two entries, review, create them',
  { tag: [TAGS.core, TAGS.source, '@kafka-only'] },
  async ({ page }) => {
    // Stored and hand-written ones too, because creating needs both names free.
    const entries = (await cat('search=okta&include_stored=true')).items;
    test.skip(
      entries.length !== 2 || entries.some((e) => !e.runnable),
      `the engine says this deployment cannot run the okta entries: ${entries.find((e) => !e.runnable)?.runnable_reason ?? `${entries.length} found, 2 expected`}`,
    );
    for (const { name } of entries) await owned.claim(sourcePath(name));
    await loginAs(page, JOURNEY_USER);
    await page.goto(`${BASE_URL}/sources`);
    await page
      .getByRole('button', { name: 'Add from catalogue', exact: true })
      .click();
    const drawer = page.getByRole('dialog', { name: 'Add from catalogue' });
    await drawer.getByPlaceholder('Search by name or dataset').fill('okta');
    const rows = drawer.locator('.ant-table-tbody tr.ant-table-row');
    await expect(rows).toHaveCount(2, { timeout: 30_000 });
    await rows.nth(0).getByRole('checkbox').check();
    await rows.nth(1).getByRole('checkbox').check();
    await shot(page, '23-catalogue-selected');
    await drawer
      .getByRole('button', { name: 'Review Catalogues', exact: true })
      .click();
    await shot(page, '24-catalogue-review');
    const picked = entries;
    const posted = page.waitForResponse(
      (r) => r.url().includes('/sources/from-catalogue'),
      { timeout: 120_000 },
    );
    await drawer
      .getByRole('button', { name: 'Upload Catalogues', exact: true })
      .click();
    const response = await posted;
    expect(response.ok(), await response.text()).toBe(true);
    const { created } =
      (await response.json()) as components['schemas']['CatalogueSourcesResponse'];
    for (const { source } of created) owned.confirm(sourcePath(source));
    await page
      .getByRole('button', { name: 'Toggle failed sources' })
      .click()
      .catch(() => undefined);
    await shot(page, '25-catalogue-result');
    await expect(drawer.getByText(/2 sources? created/)).toBeVisible({
      timeout: 30_000,
    });
    for (const entry of picked) {
      const stored = await engine<{
        versions: Record<string, unknown>;
        current: string;
      }>('GET', `/api/v1/sources/${entry.name}`);
      expect(stored.versions[stored.current]).toBeDefined();
      await engine<Record<string, unknown>>(
        'GET',
        `/api/v1/sources/${entry.name}/flow`,
      );
    }
  },
);
