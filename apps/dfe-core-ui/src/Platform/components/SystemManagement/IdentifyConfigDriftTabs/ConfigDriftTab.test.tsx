import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { TDefaultsDriftSourceItem } from '@/Platform/hooks/system/useFetchInifniteDefaultDriftSources/types';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { createRef } from 'react';
import { IdentifyConfigDriftTabs } from '.';
import { asShown, ConfigDriftTab } from './ConfigDriftTab';

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
global.IntersectionObserver = MockIntersectionObserver as any;

const driftSource = (
  source: string,
  core: boolean,
): TDefaultsDriftSourceItem => ({
  source,
  core,
  drifted: ['ttl_days'],
  ttl_days: { stored: core ? '30' : '14', default: '90' },
  common_header_type: { stored: 'string', default: 'string' },
  common_header_version: { stored: 'string', default: 'string' },
  engine: { stored: 'string', default: 'string' },
});

const onApply = vi.fn();

const server = setupServer(
  http.get(API_CONFIG_MOCKS.system.defaultsDrift.mockedUrl, () =>
    HttpResponse.json({
      items: [
        driftSource('core_source', true),
        driftSource('custom_source', false),
      ],
      total_size: 2,
      next_page_token: null,
    }),
  ),
  http.post(
    API_CONFIG_MOCKS.system.applyDefaults.mockedUrl,
    async ({ request }) => {
      onApply(await request.json());
      return HttpResponse.json({
        updated: ['custom_source'],
        unchanged: [],
      });
    },
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => onApply.mockReset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withReactQuery()
  .withTheme()
  .withWrapper(({ children }) => <App>{children}</App>);

describe('ApplyDefaultsContent', () => {
  test('applies defaults to the selected sources and skips engine-owned ones', async () => {
    const user = userEvent.setup();
    render(
      <ConfigDriftTab
        defaultsDriftSources={[
          driftSource('core_source', true),
          driftSource('custom_source', false),
        ]}
      />,
      { wrapper },
    );

    const applyButton = await screen.findByRole('button', {
      name: 'Update Configurations',
    });
    expect(applyButton).toBeDisabled();
    expect(screen.getByText('0 selected')).toBeInTheDocument();

    const coreRow = await screen.findByRole('row', { name: /core_source/ });
    expect(within(coreRow).getByRole('checkbox')).toBeDisabled();

    const customRow = screen.getByRole('row', { name: /custom_source/ });
    await user.click(within(customRow).getByRole('checkbox'));

    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(applyButton).toBeEnabled();

    await user.click(applyButton);

    await waitFor(() => {
      expect(onApply).toHaveBeenCalledWith({ sources: ['custom_source'] });
    });
    await waitFor(() => {
      expect(screen.getByText('0 selected')).toBeInTheDocument();
    });
    expect(applyButton).toBeDisabled();
  });

  test.each([
    ['common-header/timeseries', 'timeseries'],
    ['timeseries', 'timeseries'],
    ['my-common-header/x', 'my-common-header/x'],
    [90, '90'],
    [null, undefined],
  ])('reads %s as %s', (value, shown) => {
    expect(asShown(value)).toBe(shown);
  });

  test.each([
    [
      'the prefixed and bare names of one header',
      'timeseries',
      'common-header/timeseries',
      false,
    ],
    ['two different headers', 'timeseries', 'common-header/syslog', true],
  ])('treats %s as drift: %s', async (_case, stored, dflt, drifted) => {
    render(
      <ConfigDriftTab
        defaultsDriftSources={[
          {
            ...driftSource('custom_source', false),
            ttl_days: { stored: '90', default: '90' },
            common_header_type: { stored, default: dflt },
          },
        ]}
      />,
      { wrapper },
    );

    const row = await screen.findByRole('row', { name: /custom_source/ });
    expect(within(row).queryAllByText('Drift').length > 0).toBe(drifted);
  });

  test.each([
    ['a TTL', { stored: '14', default: '90' }, 'current 14, default 90'],
    [
      'a TTL with no default',
      { stored: '14', default: null },
      'current 14, default none',
    ],
  ])('shows %s as current then default', async (_case, ttl, spoken) => {
    render(
      <ConfigDriftTab
        defaultsDriftSources={[
          { ...driftSource('custom_source', false), ttl_days: ttl },
        ]}
      />,
      { wrapper },
    );

    const row = await screen.findByRole('row', { name: /custom_source/ });
    expect(within(row).getByText(spoken)).toBeInTheDocument();
    // The arrow is an icon, never ASCII punctuation in the cell.
    expect(within(row).queryByText(/\||->|Current:/)).toBeNull();
  });

  test('renders the element that loads the next page under the table', async () => {
    const loadMoreRef = createRef<HTMLDivElement>();
    render(
      <ConfigDriftTab
        defaultsDriftSources={[driftSource('custom_source', false)]}
        loadMoreRef={loadMoreRef}
      />,
      { wrapper },
    );

    await screen.findByRole('row', { name: /custom_source/ });
    expect(loadMoreRef.current).toBeInstanceOf(HTMLDivElement);
  });
});

describe('applying defaults held for review', () => {
  const PR = 'https://github.com/acme/deploy/pull/7';

  test.each([
    {
      outcome: 'every source held',
      updated: [] as string[],
      held: ['custom_source'],
      title: 'custom_source is waiting for review',
      count: null,
    },
    {
      outcome: 'some sources held',
      updated: ['custom_source'],
      held: ['second_source', 'third_source'],
      title: 'second_source, third_source are waiting for review',
      count: 'Applied 1 defaults and 0 unchanged',
    },
  ])('names them with $outcome', async ({ updated, held, title, count }) => {
    const user = userEvent.setup();
    server.use(
      http.post(API_CONFIG_MOCKS.system.applyDefaults.mockedUrl, () =>
        HttpResponse.json({
          updated: updated.map((source) => ({ source, version: '1.0.0' })),
          unchanged: [],
          awaiting_review: held,
          live: [],
          review_required: true,
          pr_url: PR,
        }),
      ),
    );
    render(<IdentifyConfigDriftTabs />, { wrapper });
    expect(
      await screen.findByText(
        /altered at once, unless the change waits for review/,
      ),
    ).toBeInTheDocument();

    await user.click(
      (await screen.findAllByRole('checkbox')).at(-1) as HTMLElement,
    );
    await user.click(
      screen.getByRole('button', { name: 'Update Configurations' }),
    );

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    if (count) expect(screen.getByText(count)).toBeInTheDocument();
    else expect(screen.queryByText(/^Applied/)).toBeNull();
  });
});

test('shows drift for a deployed table that differs from the default', () => {
  render(
    <ConfigDriftTab
      defaultsDriftSources={[
        {
          ...driftSource('custom_source', false),
          ttl_days: { stored: '90', default: '90', live: 14 },
        },
      ]}
    />,
    { wrapper },
  );

  expect(screen.getByText('current 14, default 90')).toBeInTheDocument();
});

describe('deploying applied sources', () => {
  test.each([
    { permissions: ['source:deploy'], allowed: true },
    { permissions: ['system:write'], allowed: false },
  ])(
    'offers the deploy to $permissions: $allowed and lists what was refused',
    async ({ permissions, allowed }) => {
      const user = userEvent.setup();
      const onSuccess = vi.fn();
      server.use(
        http.get('/api/v1/auth/me', () => HttpResponse.json({ permissions })),
        http.post(API_CONFIG_MOCKS.system.applyDefaults.mockedUrl, () =>
          HttpResponse.json({
            updated: [{ source: 'custom_source', version: '2.0.0' }],
            unchanged: [],
            live: [],
          }),
        ),
        http.post('/api/v1/sources/bulk', () =>
          HttpResponse.json({
            action: 'deploy',
            succeeded: [],
            failed: [{ name: 'custom_source', message: 'table is locked' }],
          }),
        ),
      );
      render(<IdentifyConfigDriftTabs onSuccess={onSuccess} />, { wrapper });
      const lastBox = async () =>
        (await screen.findAllByRole('checkbox')).at(-1) as HTMLElement;
      const submit = () =>
        screen.getByRole('button', { name: 'Update Configurations' });

      await user.click(await lastBox());
      await user.type(screen.getByLabelText('Search sources'), 'x');
      await waitFor(() => expect(submit()).toBeEnabled());
      await user.click(submit());
      await screen.findByText('Source Configs Updated');
      await user.click(await lastBox());

      if (!allowed) {
        await waitFor(() => expect(submit()).toBeDisabled());
        return;
      }
      await waitFor(() => expect(submit()).toBeEnabled());
      await user.click(submit());
      expect(
        await screen.findByText('custom_source: table is locked'),
      ).toBeInTheDocument();
      expect(onSuccess).not.toHaveBeenCalled();
    },
  );

  const boxOf = async (name: string) =>
    within(
      await screen.findByRole('row', { name: new RegExp(name) }),
    ).getByRole('checkbox');
  const submit = () =>
    screen.getByRole('button', { name: 'Update Configurations' });
  const APPLY = API_CONFIG_MOCKS.system.applyDefaults.mockedUrl;
  const at = (source: string) => ({ source, version: '2.0.0' });

  test('sends only the refused source again, and drops the one queued', async () => {
    const user = userEvent.setup();
    const sent: string[][] = [];
    const onPending = vi.fn();
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ permissions: ['*'] }),
      ),
      http.post(APPLY, () =>
        HttpResponse.json({
          updated: [at('first'), at('second')],
          unchanged: [],
          live: [],
        }),
      ),
      http.post('/api/v1/sources/bulk', async ({ request }) => {
        const { sources } = (await request.json()) as {
          sources: { source: string }[];
        };
        sent.push(sources.map(({ source }) => source));
        return HttpResponse.json({
          action: 'deploy',
          succeeded: ['first'],
          failed: [{ name: 'second', message: 'table is locked' }],
        });
      }),
    );
    render(<IdentifyConfigDriftTabs onPendingDeployCountChange={onPending} />, {
      wrapper,
    });
    await user.click(await boxOf('custom_source'));
    await user.click(submit());
    await user.click(await boxOf('first'));
    await user.click(await boxOf('second'));
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());
    await screen.findByText('second: table is locked');

    expect(screen.queryByRole('row', { name: /first/ })).toBeNull();
    expect(onPending).toHaveBeenLastCalledWith(1);
    await user.click(submit());
    await waitFor(() =>
      expect(sent).toEqual([['first', 'second'], ['second']]),
    );
  });

  test.each([
    { picked: ['first'], closes: false },
    { picked: ['first', 'second'], closes: true },
  ])(
    'closes after deploying $picked only when nothing is left: $closes',
    async ({ picked, closes }) => {
      const user = userEvent.setup();
      const onSuccess = vi.fn();
      const onPending = vi.fn();
      server.use(
        http.get('/api/v1/auth/me', () =>
          HttpResponse.json({ permissions: ['*'] }),
        ),
        http.post(APPLY, () =>
          HttpResponse.json({
            updated: [at('first'), at('second')],
            unchanged: [],
            live: [],
          }),
        ),
        http.post('/api/v1/sources/bulk', () =>
          HttpResponse.json({
            action: 'deploy',
            succeeded: picked,
            failed: [],
          }),
        ),
      );
      render(
        <IdentifyConfigDriftTabs
          onSuccess={onSuccess}
          onPendingDeployCountChange={onPending}
        />,
        { wrapper },
      );
      await user.click(await boxOf('custom_source'));
      await user.click(submit());
      for (const name of picked) await user.click(await boxOf(name));
      await waitFor(() => expect(submit()).toBeEnabled());
      await user.click(submit());

      if (closes) {
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        return;
      }
      await waitFor(() => expect(onPending).toHaveBeenLastCalledWith(1));
      expect(onSuccess).not.toHaveBeenCalled();
      expect(screen.getByRole('row', { name: /second/ })).toBeInTheDocument();
    },
  );

  test('keeps a source to deploy when it is applied again or its list fails', async () => {
    const user = userEvent.setup();
    let applied = 0;
    server.use(
      http.post(APPLY, () => {
        applied += 1;
        return HttpResponse.json({
          updated: applied === 1 ? [at('custom_source')] : [],
          unchanged: applied === 1 ? [] : [at('custom_source')],
          live: [],
        });
      }),
    );
    render(<IdentifyConfigDriftTabs />, { wrapper });
    await user.click(await boxOf('custom_source'));
    await user.click(submit());
    await screen.findByText('Source Configs Updated');

    await user.click(screen.getByText('Identify & Apply'));
    await user.click(await boxOf('custom_source'));
    server.use(
      http.get(
        API_CONFIG_MOCKS.system.defaultsDrift.mockedUrl,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await user.click(submit());

    expect(
      await screen.findByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Source Configs Updated')).toBeVisible();
    expect(await boxOf('custom_source')).toBeEnabled();
  });
});
