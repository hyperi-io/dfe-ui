import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HuntSchedule, HuntScheduleWarning } from '.';

const URL = API_CONFIG_MOCKS.governance.huntSchedule.mockedUrl;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper: Query } = buildTestWrapper().withReactQuery();
const wrapper = ({ children }: { children: ReactNode }) => (
  <Query>
    <App>{children}</App>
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
const serve = (permissions: string[], read = state()) => {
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
      return HttpResponse.json({ ...held, flatness: null });
    }),
  );
  return asked;
};

const open = async (label = /Schedule: Simple/) => {
  const user = userEvent.setup();
  render(<HuntSchedule />, { wrapper });
  await user.click(await screen.findByRole('button', { name: label }));
  return user;
};

describe('.HuntSchedule', () => {
  it('shows a reader the mode and the flatness, with the control disabled', async () => {
    const asked = serve(['hunt:read']);
    const user = await open();

    expect(await screen.findByText('2.40')).toBeInTheDocument();
    await user.click(screen.getByText('Auto leveller (beta)'));

    expect(asked).toEqual([]);
  });

  it('lets a platform admin choose the auto leveller', async () => {
    const asked = serve(['*']);
    const user = await open();

    await user.click(await screen.findByText('Auto leveller (beta)'));

    await waitFor(() =>
      expect(asked).toEqual([{ body: { mode: 'auto_level' }, ifMatch: ETAG }]),
    );
    expect(
      await screen.findByRole('button', { name: /Schedule: Auto leveller/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('1.20')).toBeInTheDocument();
  });

  it('shows a held change as held and keeps the mode in use', async () => {
    serve(
      ['*'],
      state({
        pending_mode: 'auto_level',
        review_required: true,
        review_branch: 'dfe/governance/gov_settings-hunts/abc',
      }),
    );
    await open(/Schedule: Simple \(change in review\)/);

    expect(
      await screen.findByText('Auto leveller (beta) is waiting for review'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/dfe\/governance\/gov_settings-hunts\/abc/),
    ).toBeInTheDocument();
    for (const option of screen.getAllByRole('radio')) {
      expect(option).toBeDisabled();
    }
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

  it('says when no hunt has a measured cost yet', async () => {
    serve(['*'], state({ flatness: null, costed_hunts: 0 }));
    await open();

    expect(await screen.findByText('Not measured yet')).toBeInTheDocument();
  });

  it('says the simple schedule is the default', async () => {
    serve(['*']);
    await open();

    expect(
      await screen.findByText(/Simple is the default/),
    ).toBeInTheDocument();
  });
});

describe('.HuntScheduleWarning', () => {
  const broken = (extra: Record<string, unknown> = {}) =>
    state({
      mode_error: 'governance/settings/hunts.yaml: not a mapping',
      ...extra,
    });
  const unreadable = /The schedule setting can't be read/;

  it('lets a platform admin repair it with the mode in use', async () => {
    const asked = serve(['*'], broken());
    const user = userEvent.setup();
    render(<HuntScheduleWarning />, { wrapper });

    expect(await screen.findByText(unreadable)).toHaveTextContent(
      'Save a choice to repair it.',
    );
    expect(screen.getByText(/not a mapping/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save Simple' }));

    await waitFor(() =>
      expect(asked).toEqual([{ body: { mode: 'simple' }, ifMatch: ETAG }]),
    );
    await waitFor(() =>
      expect(screen.queryByText(unreadable)).not.toBeInTheDocument(),
    );
  });

  it('tells a reader who can repair it, and offers no button', async () => {
    serve(['hunt:read'], broken());
    render(<HuntScheduleWarning />, { wrapper });

    expect(await screen.findByText(unreadable)).toHaveTextContent(
      'A platform administrator can repair it by saving a choice.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/not a mapping/)).not.toBeInTheDocument();
  });

  it('says a repair is waiting for review and offers no second one', async () => {
    serve(['*'], broken({ pending_mode: 'simple' }));
    render(<HuntScheduleWarning />, { wrapper });

    expect(await screen.findByText(unreadable)).toHaveTextContent(
      'A change is waiting for review.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows nothing while the setting reads cleanly', async () => {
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
