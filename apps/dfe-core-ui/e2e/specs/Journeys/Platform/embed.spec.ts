import { Frame, Page, expect, test } from '@playwright/test';

import { BASE_URL } from '@e2e/config/e2e.client';
import { engine } from '@e2e/config/engineApi.helpers';
import { JOURNEY_USER, prepareJourneyStack } from '@e2e/config/journey.helpers';
import { loginAs } from '@e2e/config/login.helpers';
import { TAGS } from '@e2e/config/tags.constants';
import {
  clickCreateRule,
  createdRuleId,
  hyperdxSourceId,
} from '@e2e/specs/Journeys/Detection/createRuleFromSearch.helpers';

/** The embed contract between the console and the HyperDX it frames (dfe-engine#126). */

prepareJourneyStack();

const FRAME = 'iframe[title="DFE Observe"]';
const SCHEME = 'data-mantine-color-scheme';
const OTHER_ORIGIN = 'https://other-origin.test';

type TestWindow = Window & { opened?: Window | null; heardFrom?: string[] };

test.beforeEach(async ({ page }) => {
  await loginAs(page, JOURNEY_USER);
});

/** The console's Search page with HyperDX framed in it, skipping where there is none. */
const openEmbeddedSearch = async (page: Page, query = '') => {
  await page.goto(`${BASE_URL}/observe/search${query}`);
  // The "not configured" card also shows for a frame while the console starts.
  const framed = await page
    .locator(FRAME)
    .waitFor({ timeout: 30_000 })
    .then(
      () => true,
      () => false,
    );
  const missing = page.getByText(
    'Search is not configured for this deployment.',
  );
  test.skip(
    !framed && (await missing.isVisible()),
    'this deployment has no HyperDX',
  );
  const frame = page.frameLocator(FRAME);
  await expect(frame.getByTestId('search-form')).toBeVisible({
    timeout: 30_000,
  });
  return frame;
};

const hyperdxOrigin = async (page: Page) =>
  new URL((await page.locator(FRAME).getAttribute('src')) ?? '').origin;

const innerFrame = async (page: Page): Promise<Frame> => {
  const element = await page.locator(FRAME).elementHandle();
  const frame = await element?.contentFrame();
  if (!frame) throw new Error('the console framed nothing');
  return frame;
};

test.describe('', { tag: [TAGS.core] }, () => {
  test('?embed=1 shows no HyperDX nav inside the console', async ({
    page,
    context,
  }) => {
    const frame = await openEmbeddedSearch(page);
    await expect(frame.getByTestId('app-nav')).toHaveCount(0);

    // The same view outside the console has the nav, so its absence above counts.
    const standalone = await context.newPage();
    await standalone.goto(`${await hyperdxOrigin(page)}/search`);
    await expect(standalone.getByTestId('app-nav')).toBeVisible({
      timeout: 30_000,
    });
  });

  test('a theme change in the console reaches the embedded app without reloading it', async ({
    page,
  }) => {
    const frame = await openEmbeddedSearch(page);
    const html = frame.locator('html');
    await expect(html).toHaveAttribute(SCHEME, 'light');
    const loaded = await innerFrame(page);
    await loaded.evaluate(() => {
      (window as TestWindow).heardFrom = [];
    });

    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(html).toHaveAttribute(SCHEME, 'dark');
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(html).toHaveAttribute(SCHEME, 'light');

    // A reload would have dropped what was set on the frame's window.
    expect(
      await (
        await innerFrame(page)
      ).evaluate(() => (window as TestWindow).heardFrom),
    ).toEqual([]);
  });

  test('a theme message from another origin is ignored', async ({
    context,
  }) => {
    await context.route(`${OTHER_ORIGIN}/**`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>other</title>' }),
    );
    // Another origin opens the console, which lets it post into the framed app.
    const other = await context.newPage();
    await other.goto(`${OTHER_ORIGIN}/`);
    const opened = context.waitForEvent('page');
    await other.evaluate((url) => {
      (window as TestWindow).opened = window.open(url);
    }, `${BASE_URL}/observe/search`);
    const consolePage = await opened;
    const frame = consolePage.frameLocator(FRAME);
    const html = frame.locator('html');
    await expect(frame.getByTestId('search-form')).toBeVisible({
      timeout: 30_000,
    });
    await expect(html).toHaveAttribute(SCHEME, 'light');

    const inner = await innerFrame(consolePage);
    await inner.evaluate(() => {
      const target = window as TestWindow;
      target.heardFrom = [];
      window.addEventListener('message', (event) =>
        target.heardFrom?.push(event.origin),
      );
    });
    await other.evaluate(() => {
      (window as TestWindow).opened?.frames[0]?.postMessage(
        { type: 'DFE_SET_THEME', theme: 'dark' },
        '*',
      );
    });

    // It arrived, and two painted frames later the app still has not taken it.
    await expect
      .poll(() => inner.evaluate(() => (window as TestWindow).heardFrom))
      .toContain(OTHER_ORIGIN);
    await inner.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    await expect(html).toHaveAttribute(SCHEME, 'light');

    // The same message from the frame's own origin is taken, so the check can fail.
    await inner.evaluate(() =>
      window.postMessage(
        { type: 'DFE_SET_THEME', theme: 'dark' },
        window.location.origin,
      ),
    );
    await expect(html).toHaveAttribute(SCHEME, 'dark');
  });

  test('Create Rule from an embedded search lands in the console rule', async ({
    page,
    context,
  }) => {
    await openEmbeddedSearch(page);
    const sourceId = await hyperdxSourceId(
      page,
      await hyperdxOrigin(page),
      'main',
    );
    const mark = `embed${Date.now()}`;
    const to = Date.now();
    const query = new URLSearchParams({
      source: sourceId,
      where: `_json.cr_mark:"${mark}"`,
      whereLanguage: 'lucene',
      select: '_timestamp,_json',
      from: String(to - 3_600_000),
      to: String(to),
    });
    const frame = await openEmbeddedSearch(page, `?${query}`);
    const button = frame.getByTestId('create-rule-from-search-button');
    await expect(button).toBeEnabled({ timeout: 30_000 });

    const created = await clickCreateRule(page, context, button);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = createdRuleId(created.body);
    try {
      const editor = created.editor;
      if (!editor) throw new Error('the saved rule opened in no tab');
      await expect(editor).toHaveURL(
        (url) =>
          url.origin === new URL(BASE_URL).origin &&
          url.searchParams.get('name') === id,
      );
      const field = (label: string) =>
        editor.locator(`dt:text-is("${label}:") + dd`);
      await expect(field('Source Table')).toHaveText('main');
      await expect(field('Source DB')).toHaveText('dfe');
      await expect(field('Where Clause')).toContainText(mark);
      // Nothing the export leaves to be filled reaches the reader.
      await expect(
        editor.getByText(/\{\{|\{timestamp_condition\}/),
      ).toHaveCount(0);
    } finally {
      await engine('DELETE', `/api/v1/rules/${id}`);
    }
  });
});
