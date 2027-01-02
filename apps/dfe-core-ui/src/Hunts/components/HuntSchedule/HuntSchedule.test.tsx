import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { focusManager } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { HELD_POLL_MS } from '@/Hunts/hooks/useFetchHuntSchedule';
import { HuntSchedule, HuntScheduleWarning } from '.';

const URL = API_CONFIG_MOCKS.governance.huntSchedule.mockedUrl;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper: Query } = buildTestWrapper().withReactQuery();
const wrapper = ({ children }: { children: ReactNode }) => (
  <Query>
    {/* jsdom ends no transition, and the dialog takes focus when one ends. */}
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>{children}</App>
    </ConfigProvider>
  </Query>
);

const state = (extra: Record<string, unknown> = {}) => ({
  mode: 'simple',
  pending_mode: null,
  flatness: 2.4,
  costed_hunts: 3,
  review_required: false,
  pr_url: null,
  review_branch: null,
  ...extra,
});

const ETAG = '"revision-1"';

/** Serves a signed-in user holding *permissions*, and records each write. */
const serve = (permissions: string[], read = state(), written = {}) => {
  const asked: unknown[] = [];
  let held = read;
  server.use(
    API_CONFIG_MOCKS.auth.me.get.success({
      mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
    }),
    http.get(URL, () => HttpResponse.json(held, { headers: { ETag: ETAG } })),
    http.put(URL, async ({ request }) => {
      asked.push({
        body: await request.json(),
        ifMatch: request.headers.get('If-Match'),
      });
      // The write answers no flatness, so the figure comes from the next read.
      held = state({ mode: 'auto_level', flatness: 1.2 });
      const answer = { ...held, flatness: null, ...written };
      if ('pr_url' in written) {
        held = state({ ...written, pr_url: null });
      }
      return HttpResponse.json(answer);
    }),
  );
  return asked;
};

const open = async (label = /Schedule: Simple/) => {
  const user = userEvent.setup();
  render(<HuntSchedule />, { wrapper });
  await user.click(await screen.findByRole('button', { name: label }));
  await screen.findByRole('dialog', { name: 'Hunt schedule' });
  return user;
};

describe('.HuntSchedule', () => {
  it('shows a reader the mode as text and who can change it', async () => {
    serve(['hunt:read']);
    await open();

    expect(await screen.findByText('Current schedule:')).toHaveTextContent(
      'Current schedule: Simple',
    );
    expect(
      screen.getByText('Only a platform administrator can change this.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/saves as soon as/)).not.toBeInTheDocument();
  });

  it('saves the auto leveller as soon as an admin picks it, and says so', async () => {
    const asked = serve(['*']);
    const user = await open();

    await user.click(await screen.findByText('Auto leveller'));

    await waitFor(() =>
      expect(asked).toEqual([{ body: { mode: 'auto_level' }, ifMatch: ETAG }]),
    );
    expect(await screen.findByText('Hunt schedule saved')).toBeInTheDocument();
    expect(await screen.findByText('1.20')).toBeInTheDocument();
    expect(screen.getByText(/1\.00 is perfectly even/)).toBeInTheDocument();
  });

  it('stays open until a save answers, then shows the refusal', async () => {
    serve(['*']);
    let answer = () => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.put(URL, async () => {
        await held;
        return HttpResponse.json({ detail: 'try later' }, { status: 503 });
      }),
    );
    const user = await open();

    await user.click(await screen.findByText('Auto leveller'));
    const dialog = screen.getByRole('dialog', { name: 'Hunt schedule' });
    await user.keyboard('{Escape}');
    expect(
      within(dialog).getByRole('button', { name: 'Close' }),
    ).toBeDisabled();
    answer();

    expect(await within(dialog).findByText('try later')).toBeInTheDocument();
  });

  it.each([
    { code: 'service_unavailable', title: 'The schedule was not changed' },
    { code: 'change_unconfirmed', title: 'The schedule may not have changed' },
  ])('titles a $code save "$title"', async ({ code, title }) => {
    serve(['*']);
    server.use(
      http.put(URL, () =>
        HttpResponse.json(
          { title: 'Service Unavailable', code, detail: 'try later' },
          { status: 503 },
        ),
      ),
    );
    const user = await open();

    await user.click(await screen.findByText('Auto leveller'));

    expect(await screen.findByText(title)).toBeInTheDocument();
  });

  it('keeps the review link of a held change after its pop-up closes', async () => {
    serve(['*'], state(), {
      mode: 'simple',
      pending_mode: 'auto_level',
      review_required: true,
      review_branch: 'dfe/governance/gov_settings-hunts/abc',
      pr_url: 'https://forge.example/pr/7',
    });
    const user = userEvent.setup();
    render(
      <>
        <HuntSchedule />
        <HuntScheduleWarning />
      </>,
      { wrapper },
    );
    await user.click(
      await screen.findByRole('button', { name: /Schedule: Simple/ }),
    );

    await user.click(await screen.findByText('Auto leveller'));

    const dialog = await screen.findByRole('dialog', { name: 'Hunt schedule' });
    expect(
      await within(dialog).findByText(
        'Saving Auto leveller is waiting for review',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', 'https://forge.example/pr/7');
    expect(
      within(dialog).getByText(/gov_settings-hunts\/abc/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Current schedule:')).toHaveTextContent(
      'Current schedule: Simple',
    );
    expect(screen.queryByText('Hunt schedule saved')).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    // The announcement is an alert too, so the page's own is picked by its kind.
    const banner = screen
      .getAllByRole('alert')
      .find((alert) => alert.matches('.ant-alert-banner')) as HTMLElement;
    expect(banner).toHaveTextContent(
      'Saving Auto leveller is waiting for review',
    );
    expect(banner).toHaveTextContent('gov_settings-hunts/abc');
    expect(
      within(banner).getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', 'https://forge.example/pr/7');
  });

  it('says on its button whether the dialog is open, and Escape returns focus', async () => {
    serve(['*']);
    const user = userEvent.setup();
    render(<HuntSchedule />, { wrapper });
    const trigger = await screen.findByRole('button', {
      name: /Schedule: Simple/,
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    trigger.focus();
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Hunt schedule' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() =>
      expect(dialog).toContainElement(document.activeElement as HTMLElement),
    );

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'false'),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('shows nothing and asks nothing for a user who may not read hunts', async () => {
    let reads = 0;
    let signedIn = false;
    server.use(
      http.get(API_CONFIG_MOCKS.auth.me.mockedUrl, () => {
        signedIn = true;
        return HttpResponse.json({
          ...ADMIN_MOCKED_RESPONSE,
          permissions: ['source:read'],
        });
      }),
      http.get(URL, () => {
        reads += 1;
        return HttpResponse.json(state());
      }),
    );

    render(<HuntSchedule />, { wrapper });
    await waitFor(() => expect(signedIn).toBe(true));

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(reads).toBe(0);
  });

  it('shows no load figure until there is one', async () => {
    serve(['*'], state({ flatness: null, costed_hunts: 0 }));
    await open();

    expect(
      await screen.findByText(/Simple is the default/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('How evenly hunts are spread:'),
    ).not.toBeInTheDocument();
  });
});

describe('.HuntScheduleWarning', () => {
  const fault =
    "governance/settings/hunts.yaml names schedule_mode 'fastest', which is neither simple nor auto_level";
  const broken = (extra: Record<string, unknown> = {}) =>
    state({ mode_error: fault, ...extra });
  const unreadable = /The schedule setting can't be read/;

  it('lets a platform admin repair it with the mode in use', async () => {
    const asked = serve(['*'], broken());
    const user = userEvent.setup();
    render(<HuntScheduleWarning />, { wrapper });

    expect(await screen.findByText(unreadable)).toHaveTextContent(
      'Save a choice to repair it.',
    );
    expect(
      screen.getByText(
        "The settings file asks for a schedule called 'fastest', which doesn't exist.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(fault)).not.toBeVisible();
    await user.click(screen.getByText('Details'));
    expect(screen.getByText(fault)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save Simple' }));

    await waitFor(() =>
      expect(asked).toEqual([{ body: { mode: 'simple' }, ifMatch: ETAG }]),
    );
    await waitFor(() =>
      expect(screen.queryByText(unreadable)).not.toBeInTheDocument(),
    );
  });

  it('names the schedule in use when the file keeps the auto leveller', async () => {
    serve(['*'], broken({ mode: 'auto_level' }));
    render(<HuntScheduleWarning />, { wrapper });

    expect(await screen.findByText(unreadable)).toHaveTextContent(
      'so hunts run on the auto leveller.',
    );
  });

  it.each([
    {
      mode: 'simple',
      button: 'Save Simple',
      running: /hunts run on the simple schedule/,
      code: 'change_unconfirmed',
      said: /^May not be saved: try later/,
    },
    {
      mode: 'auto_level',
      button: 'Save Auto leveller',
      running: /hunts run on the auto leveller/,
      code: 'service_unavailable',
      said: /^Not saved: try later/,
    },
  ])(
    'names the $mode schedule and what a $code repair did',
    async ({ mode, button, running, code, said }) => {
      serve(['*'], state({ mode, mode_error: 'bad settings file' }));
      server.use(
        http.put(URL, () =>
          HttpResponse.json(
            { title: 'Service Unavailable', code, detail: 'try later' },
            { status: 503 },
          ),
        ),
      );
      const user = userEvent.setup();
      render(<HuntScheduleWarning />, { wrapper });

      expect(await screen.findByText(running)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: button }));

      expect(await screen.findByText(said)).toBeInTheDocument();
    },
  );

  it('keeps a refused repair on the page until closed, though the fault has gone', async () => {
    serve(['*']);
    let reads = 0;
    server.use(
      http.get(URL, () => {
        reads += 1;
        return HttpResponse.json(
          state(reads === 1 ? { mode_error: 'bad settings file' } : {}),
          { headers: { ETag: ETAG } },
        );
      }),
      http.put(URL, () =>
        HttpResponse.json({ detail: 'someone else saved' }, { status: 412 }),
      ),
    );
    const user = userEvent.setup();
    render(<HuntScheduleWarning />, { wrapper });

    await user.click(
      await screen.findByRole('button', { name: 'Save Simple' }),
    );

    await waitFor(() =>
      expect(screen.queryByText(/setting can't be read/)).toBeNull(),
    );
    expect(screen.getByText('someone else saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close/i }));
    await waitFor(() =>
      expect(screen.queryByText('someone else saved')).toBeNull(),
    );
  });

  it('says so plainly where the fault names no schedule', async () => {
    serve(['*'], broken({ mode_error: "hunts.yaml can't be read as YAML" }));
    render(<HuntScheduleWarning />, { wrapper });

    expect(
      await screen.findByText(
        "The settings file isn't written in a way the engine can read.",
      ),
    ).toBeInTheDocument();
  });

  it('tells a reader who can repair it, and offers no button', async () => {
    serve(['hunt:read'], broken());
    render(<HuntScheduleWarning />, { wrapper });

    expect(await screen.findByText(unreadable)).toHaveTextContent(
      'A platform administrator can repair it by saving a choice.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('Details')).not.toBeInTheDocument();
  });

  it.each([['*'], ['hunt:read']])(
    'says what waits and where, holding %s',
    async (permission) => {
      serve(
        [permission],
        broken({
          pending_mode: 'simple',
          review_required: true,
          review_branch: 'dfe/governance/gov_settings-hunts/abc',
        }),
      );
      render(<HuntScheduleWarning />, { wrapper });

      expect(await screen.findByText(unreadable)).toHaveTextContent(
        'Saving Simple is waiting for review.',
      );
      expect(screen.getByText(/gov_settings-hunts\/abc/)).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    },
  );

  it('shows a reader a held change while the file reads cleanly', async () => {
    serve(
      ['hunt:read'],
      state({
        mode_error: null,
        pending_mode: 'auto_level',
        review_required: true,
        review_branch: 'dfe/governance/gov_settings-hunts/abc',
      }),
    );
    render(<HuntScheduleWarning />, { wrapper });

    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent(
      'Saving Auto leveller is waiting for review',
    );
    expect(banner).toHaveTextContent('Hunts stay on Simple');
    expect(banner).toHaveTextContent('gov_settings-hunts/abc');
  });

  it('shows nothing while nothing waits and the setting reads cleanly', async () => {
    let reads = 0;
    server.use(
      API_CONFIG_MOCKS.auth.me.get.success({
        mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] },
      }),
      http.get(URL, () => {
        reads += 1;
        return HttpResponse.json(state({ mode_error: null }));
      }),
    );
    render(<HuntScheduleWarning />, { wrapper });
    await waitFor(() => expect(reads).toBe(1));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

/** The reads of the schedule, answered by *answer* after the user's own. */
const reading = (answer: () => Response) =>
  server.use(
    API_CONFIG_MOCKS.auth.me.get.success({
      mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] },
    }),
    http.get(URL, answer),
  );

const broken503 = () =>
  HttpResponse.json(
    { title: 'Unavailable', detail: 'no schedule store' },
    { status: 503 },
  );

describe('a hunt schedule that cannot be read', () => {
  it('says so on the page and reads again on request', async () => {
    let up = false;
    reading(() =>
      up
        ? HttpResponse.json(state(), { headers: { ETag: ETAG } })
        : broken503(),
    );
    render(<HuntScheduleWarning />, { wrapper });

    expect(
      await screen.findByText('Could not read the hunt schedule'),
    ).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Could not read the hunt schedule'),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps the mode it read and turns the choice off', async () => {
    let down = false;
    reading(() =>
      down
        ? broken503()
        : HttpResponse.json(state(), { headers: { ETag: ETAG } }),
    );
    const user = await open();
    expect(await screen.findByRole('radio', { name: 'Simple' })).toBeEnabled();
    down = true;
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    const dialog = screen.getByRole('dialog', { name: 'Hunt schedule' });
    expect(
      await within(dialog).findByText('Could not read the hunt schedule'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('radio', { name: 'Simple' }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: 'Try again' }),
    ).toBeEnabled();
    await user.keyboard('{Escape}');
    focusManager.setFocused(undefined);
  });

  it('shows the mode just saved when the read after it fails', async () => {
    let saved = false;
    reading(() =>
      saved
        ? broken503()
        : HttpResponse.json(state(), { headers: { ETag: ETAG } }),
    );
    server.use(
      http.put(URL, () => {
        saved = true;
        return HttpResponse.json(state({ mode: 'auto_level' }));
      }),
    );
    const user = await open();

    await user.click(
      await screen.findByRole('radio', { name: 'Auto leveller' }),
    );

    expect(
      await screen.findByRole('button', { name: /Schedule: Auto leveller/ }),
    ).toBeInTheDocument();
  });

  it('drops a held change once a later read shows it merged', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let merged = false;
    reading(() =>
      HttpResponse.json(
        merged
          ? state({ mode: 'auto_level' })
          : state({ pending_mode: 'auto_level', review_required: true }),
      ),
    );
    render(<HuntScheduleWarning />, { wrapper });
    const notice = 'Saving Auto leveller is waiting for review';
    expect(await screen.findByText(notice)).toBeInTheDocument();

    merged = true;
    await act(() => vi.advanceTimersByTimeAsync(HELD_POLL_MS));

    await waitFor(() =>
      expect(screen.queryByText(notice)).not.toBeInTheDocument(),
    );
    vi.useRealTimers();
  });

  it.each([
    { case: 'a clean setting', read: state() },
    { case: 'a broken setting', read: state({ mode_error: 'bad file' }) },
  ])('offers no save for $case read with no revision', async ({ read }) => {
    reading(() => HttpResponse.json(read));
    render(
      <>
        <HuntScheduleWarning />
        <HuntSchedule />
      </>,
      { wrapper },
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /Schedule: Simple/ }),
    );

    expect(
      await screen.findByText(/no revision of the setting/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save Simple' }),
    ).not.toBeInTheDocument();
  });
});
