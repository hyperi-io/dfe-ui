import { expect, test } from '@playwright/test';

import { JOURNEY_USER, prepareJourneyStack } from '@e2e/config/journey.helpers';
import { loginAs } from '@e2e/config/login.helpers';
import {
  makeLinkedArtefact,
  makeSource,
  openProcessingTab,
  openSource,
  removeArtefact,
  removeSource,
  writeProgram,
} from '@e2e/config/sourceFixtures';
import { TAGS } from '@e2e/config/tags.constants';

/** A receiver source running the vrl transform, with a program and a linked file. */
const SOURCE = 'e2eprocvrl';
// A docker-slim deployment offers no dfe-fetcher, so it refuses this one.
const FETCHED = 'e2eprocfetch';
/** No meta schema, not deployed. */
const BARE = 'e2eprocbare';
const ARTEFACT = 'e2e-proc-artefact';
const LINKED_FILE = 'e2e_library.vrl';

prepareJourneyStack();

test.beforeAll(async () => {
  await makeSource({ name: SOURCE, transform: 'vrl' });
  await writeProgram(SOURCE);
  await makeLinkedArtefact(ARTEFACT, SOURCE, LINKED_FILE);
  await makeSource({ name: FETCHED, fetched: true });
  await makeSource({ name: BARE, bare: true });
});

test.afterAll(async () => {
  for (const name of [SOURCE, FETCHED, BARE]) {
    await removeSource(name);
  }
  await removeArtefact(ARTEFACT);
});

test.beforeEach(async ({ page }) => {
  await loginAs(page, JOURNEY_USER);
});

test.describe('', { tag: [TAGS.core, TAGS.source] }, () => {
  test('Receiver routing', async ({ page }) => {
    await openProcessingTab(page, SOURCE);

    await expect(
      page.getByRole('heading', { name: 'dfe-receiver routing', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /Compiled by the receiver compiler into config\.routing, config\.rules/,
      ),
    ).toBeVisible();

    /* Scoped: the source's own match rule is shown above the tabs as well.
     The match field carries no `_json.` prefix -- the receiver splits on '.'
     and walks the raw payload, so that prefix is a segment no record has. The
     engine compiles it to one `equals` row on the source's own name, shown once
     from the sources and once on the receiver. */
    const rule = page.locator('dl').filter({ hasText: 'From the sources' });
    await expect(rule.getByText('tags.collector.type')).toHaveCount(2);
    await expect(rule.getByText('equals', { exact: true })).toHaveCount(2);
    await expect(rule.getByText(SOURCE, { exact: true })).toHaveCount(2);

    /* The routing is synced, so no sync action is offered */
    await expect(page.getByText('synced', { exact: true })).toBeVisible();
    await expect(page.getByText('drift', { exact: true })).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Sync routing', exact: true }),
    ).toBeHidden();
  });

  test('Transform instance', async ({ page }) => {
    await openProcessingTab(page, SOURCE);

    await expect(
      page.getByRole('radio', { name: /dfe-transform-vrl[\s\S]*Running/ }),
    ).toBeVisible();

    /* The file set the manifest declares for this app */
    await expect(
      page.getByRole('tab', { name: 'transforms', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('tab', { name: 'enrichment', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Read from config.transforms.dir. Accepts .vrl.'),
    ).toBeVisible();

    /* The written program, and the file resolved from the library */
    await expect(page.getByText(`${SOURCE}.vrl`)).toBeVisible();
    await expect(page.getByText(LINKED_FILE)).toBeVisible();
  });

  test('Library link', async ({ page }) => {
    await openProcessingTab(page, SOURCE);

    /* The link is pinned a version behind the artefact's current one */
    await expect(page.getByText(`${ARTEFACT}@1`)).toBeVisible();
    await expect(page.getByText('outdated', { exact: true })).toBeVisible();
    await expect(
      page.getByText('edited locally', { exact: true }),
    ).toBeHidden();

    await expect(
      page.getByRole('button', { name: 'Link from library', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Relink all', exact: true }),
    ).toBeVisible();
  });

  test('A source with no meta schema, not deployed, offers no Processing tab', async ({
    page,
  }) => {
    await openSource(page, BARE);

    await expect(
      page.getByRole('tab', { name: 'Flow', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('tab', { name: 'Processing', exact: true }),
    ).toBeHidden();
  });

  test('A fetcher source starts at its fetcher, with no receiver routing', async ({
    page,
  }) => {
    await openProcessingTab(page, FETCHED);

    const fetcher = page.getByRole('heading', {
      name: 'dfe-fetcher',
      exact: true,
    });
    await expect(fetcher).toBeVisible();
    /* Deploying the source deployed its fetcher, so the card offers its removal */
    await expect(
      page.getByRole('button', { name: 'Undeploy', exact: true }),
    ).toHaveCount(1);

    /* Its records never pass the receiver, so there is no rule there to report */
    await expect(
      page.getByRole('heading', { name: 'dfe-receiver routing', exact: true }),
    ).toBeHidden();
    await expect(page.getByText('no rule', { exact: true })).toHaveCount(0);

    /* The fetcher is where its records start, so it leads and the transform follows */
    const transform = page.getByRole('heading', {
      name: 'Transform',
      exact: true,
    });
    const [fetcherTop, transformTop] = await Promise.all(
      [fetcher, transform].map(
        async (heading) => (await heading.boundingBox())?.y ?? Number.NaN,
      ),
    );
    expect(fetcherTop).toBeLessThan(transformTop);
  });
});
