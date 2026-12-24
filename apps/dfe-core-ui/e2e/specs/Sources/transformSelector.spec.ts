import { Page, expect, test } from '@playwright/test';

import { engine } from '@e2e/config/engineApi.helpers';
import { JOURNEY_USER, prepareJourneyStack } from '@e2e/config/journey.helpers';
import { loginAs } from '@e2e/config/login.helpers';
import {
  makeSource,
  openProcessingTab,
  removeSource,
} from '@e2e/config/sourceFixtures';
import { TAGS } from '@e2e/config/tags.constants';

/**
 * The transform a source runs is one choice out of the catalogued transforms.
 *
 * The engine refuses an instance of a transform the source does not name, and
 * removes one the source stops naming, so the source write is the only way to
 * move a source between them. What is asserted is the resulting SOURCE and not
 * the click: the engine's answer and the screen have to agree.
 */

/**
 * One source per transform app, so a per-app surface can be told from a
 * per-source one. dfe-transform-elastic selects a compiled-in program by source
 * name and reads no authored files, so it is the one app with nothing to edit.
 */
const TRANSFORMS = [
  { transform: 'vrl', source: 'e2etransvrl', files: '.vrl' },
  { transform: 'vector', source: 'e2etransvector', files: 'any' },
  { transform: 'elastic', source: 'e2etranselastic', files: null },
] as const;

const SOURCE = TRANSFORMS[0].source;
/** The source the switch moves, so the others keep the transform they name. */
const SWITCHED = 'e2etransswitch';

prepareJourneyStack();

test.beforeAll(async () => {
  for (const { transform, source } of TRANSFORMS) {
    await makeSource({ name: source, transform });
  }
});

test.afterAll(async () => {
  for (const { source } of TRANSFORMS) {
    await removeSource(source);
  }
  await removeSource(SWITCHED);
});

test.beforeEach(async ({ page }) => {
  await loginAs(page, JOURNEY_USER);
});

const option = (page: Page, transform: string) =>
  page.getByRole('radio', { name: new RegExp(`dfe-transform-${transform}`) });

/** The engine's own answer for which transform a source names. */
const namedTransform = async (source: string) => {
  const body = await engine<{
    current: string;
    versions: Record<string, { transform?: { engine?: string } }>;
  }>('GET', `/api/v1/sources/${source}`);
  return body.versions[body.current]?.transform?.engine;
};

/**
 * Confirm the switch once the catalogue has answered.
 *
 * Until then the button shows a spinner and the click is ignored, so the
 * source is never written.
 */
const confirmSwitch = async (page: Page) => {
  const confirm = page
    .getByRole('dialog')
    .getByRole('button', { name: 'Switch transform' });
  await expect(confirm).not.toHaveClass(/ant-btn-loading/, { timeout: 30_000 });
  await confirm.click();
};

test.describe('', { tag: [TAGS.core, TAGS.source] }, () => {
  for (const { transform, source, files } of TRANSFORMS) {
    test(`${transform}: the source carries its transform as one choice`, async ({
      page,
    }) => {
      await openProcessingTab(page, source);

      await expect(
        page.getByRole('heading', { name: 'Transform', exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/One transform per source/)).toBeVisible();
      for (const other of TRANSFORMS) {
        await expect(option(page, other.transform)).toBeChecked({
          checked: other.transform === transform,
        });
      }
      await expect(page.getByText('Running for this source.')).toHaveCount(1);
      await expect(page.getByText('Not deployed for this source.')).toHaveCount(
        0,
      );

      // dfe-fetcher deploys and undeploys for real, but its card belongs to
      // fetcher sources, so a receiver source shows none.
      await expect(
        page.getByRole('heading', { name: 'dfe-fetcher', exact: true }),
      ).toBeHidden();
      await expect(option(page, 'fetcher')).toHaveCount(0);

      // The source names which transform runs, so nothing is deployed by hand.
      await expect(
        page.getByRole('button', { name: 'Deploy', exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Undeploy', exact: true }),
      ).toHaveCount(0);

      // Only an app that authors files gets an editor, one for this source.
      await expect(page.getByText('Files', { exact: true })).toHaveCount(
        files ? 1 : 0,
      );
      await expect(
        page.getByRole('tab', { name: 'transforms', exact: true }),
      ).toHaveCount(files ? 1 : 0);
      if (files === '.vrl') {
        await expect(
          page.getByText('Read from config.transforms.dir. Accepts .vrl.'),
        ).toBeVisible();
      }
    });
  }

  test('the confirm names both ends, and cancelling writes nothing', async ({
    page,
  }) => {
    await openProcessingTab(page, SOURCE);

    await option(page, 'vector').click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(`Switch the transform for ${SOURCE}`);
    await expect(dialog).toContainText(
      'dfe-transform-vector takes over from dfe-transform-vrl',
    );

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(option(page, 'vrl')).toBeChecked();
    expect(await namedTransform(SOURCE)).toBe('vrl');
  });

  test('the switch writes the source, and the screen carries the answer', async ({
    page,
  }) => {
    await makeSource({ name: SWITCHED, transform: 'vrl' });
    await openProcessingTab(page, SWITCHED);
    await expect(option(page, 'vrl')).toBeChecked();

    // The answer and not the request, so the engine is read after it has written.
    const write = page.waitForResponse(
      (res) =>
        res.request().method() === 'PUT' &&
        res.url().endsWith(`/api/v1/sources/${SWITCHED}`),
    );
    await option(page, 'vector').click();
    await confirmSwitch(page);

    // The choice is written to the SOURCE. Nothing is deployed, and no app
    // endpoint is called: the engine derives the instance from the source.
    const sent = (await write).request();
    expect(JSON.parse(sent.postData() ?? '{}').transform).toMatchObject({
      engine: 'vector',
      variant: null,
    });

    // How many of an app a deployment can run is the deployment's own answer, so
    // the screen is asserted against the engine rather than against a guess: the
    // new engine reads as selected where it was accepted, and the refusal lands
    // on the option where it was not.
    if ((await namedTransform(SWITCHED)) === 'vector') {
      await expect(option(page, 'vector')).toBeChecked();
    } else {
      const refusal = /this deployment runs .* dfe-transform-vector/;
      await expect(page.getByRole('dialog').getByText(refusal)).toBeVisible();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Cancel' })
        .click();
      // The reason sits ON the option, so it is read where the choice is made,
      // and the option is not offered again.
      await expect(page.getByRole('radio', { name: refusal })).toBeDisabled();
      await expect(option(page, 'vrl')).toBeChecked();
    }
  });

  // Last in the file: it frees vector by removing the source that holds it.
  test('moves a source to a transform nothing else holds, in one action', async ({
    page,
  }) => {
    await removeSource(TRANSFORMS[1].source);
    await makeSource({ name: SWITCHED, transform: 'vrl' });
    await openProcessingTab(page, SWITCHED);

    await option(page, 'vector').click();
    await confirmSwitch(page);

    await expect(option(page, 'vector')).toBeChecked();
    expect(await namedTransform(SWITCHED)).toBe('vector');
  });
});
