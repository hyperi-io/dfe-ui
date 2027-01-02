import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { RECEIVER_ROUTING_BLOCKS } from '@/core/config/api/endpoints/generator/mocks/apps';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { SourceDetailsProvider } from '@/Sources/contexts/SourceDetailsContext';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { useSearchParams } from 'next/navigation';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { SourceProcessingTabContent } from '.';
import { server } from './SourceProcessingTabContent.mocks';

// Ace needs a real browser; the tab layout under test does not.
vi.mock('@/core/components/AceEditor/AnnotatedAceEditor', () => ({
  AnnotatedAceEditor: () => <textarea aria-label="editor" />,
}));

// The sources list behind the tab pages on one; jsdom has none.
class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withListSourcesProvider({})
  .withWrapper(({ children }) => (
    <SourceDetailsProvider>{children}</SourceDetailsProvider>
  ));

const SELECTED = 'seedfetch';

type SourceUnderTest = {
  origin: 'receiver' | 'fetcher';
  name?: string;
  /** The family a fetcher source polls. */
  sourceType?: string;
};

const sourceOn = ({
  origin,
  name = SELECTED,
  sourceType = 'crates_io',
}: SourceUnderTest): TSourceVersionDetail => ({
  source: name,
  resource_type: 'custom',
  display_name: 'Seed Source',
  description: '',
  enabled: true,
  current: '1.0.0',
  deployed_version: '1.0.0',
  selected: '1.0.0',
  versions: ['1.0.0'],
  state: 'active',
  current_table_topic_type: 'own',
  version: {
    origin,
    date_time: '2026-10-17T00:00:00Z',
    archive: false,
    schema: {
      meta_schema: 'meta/syslog',
      meta_schema_version: '1.0.0',
      engine: '',
    },
    fetcher:
      origin === 'fetcher'
        ? { source_type: sourceType, topic: 'own', config: {} }
        : null,
    match:
      origin === 'receiver'
        ? {
            field: 'tags.collector.type',
            operator: 'equals',
            value: name,
            negate: false,
          }
        : null,
  },
});

/** The tab for a selected source, with `pending` holding the engine's report on it back. */
const renderTabFor = (
  source: SourceUnderTest,
  { pending = false }: { pending?: boolean } = {},
) => {
  const name = source.name ?? SELECTED;
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams({
      source_name: name,
      source_version: '1.0.0',
    }) as ReturnType<typeof useSearchParams>,
  );
  server.use(
    pending
      ? http.get(
          API_CONFIG_MOCKS.sources.sourceVersion.mockedUrl
            .replace('{name}', name)
            .replace('{version}', '1.0.0'),
          async () => {
            await delay('infinite');
            return HttpResponse.json(sourceOn(source));
          },
        )
      : API_CONFIG_MOCKS.sources.sourceVersion.get.success({
          name,
          version: '1.0.0',
          mockedResponse: sourceOn(source),
        }),
  );
  return render(
    <SourceProcessingTabContent
      source={name}
      transformSlot={<div data-testid="transform-slot" />}
    />,
    { wrapper },
  );
};

const renderTabOn = (origin: SourceUnderTest['origin']) =>
  renderTabFor({ origin });

afterEach(() => {
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams() as ReturnType<typeof useSearchParams>,
  );
});

describe('SourceProcessingTabContent', () => {
  it('puts the receiver routing rule on a receiver source page', async () => {
    renderTabFor({ origin: 'receiver', name: 'syslog' });

    expect(
      await screen.findByRole('heading', { name: 'dfe-receiver routing' }),
    ).toBeInTheDocument();
    // The compiled rule and the deployed one, side by side.
    expect(await screen.findAllByText('event.dataset')).toHaveLength(2);
  });

  it('lifts the transforms into the slot and leaves the fetcher its own card', async () => {
    renderTabOn('fetcher');

    expect(await screen.findByTestId('transform-slot')).toBeInTheDocument();
    // A fetcher is per-source too, and deploying one is a real action, so it
    // keeps a card of its own rather than joining the transform choice.
    expect(
      screen.getByRole('heading', { name: 'dfe-fetcher' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('dfe-transform-vrl')).not.toBeInTheDocument();
    expect(screen.queryByText('dfe-transform-elastic')).not.toBeInTheDocument();
  });

  it('offers a deploy only for the per-source app that takes one', async () => {
    renderTabOn('fetcher');

    expect(
      await screen.findAllByText('Not deployed for this source.'),
    ).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Deploy/ })).toHaveLength(1);
  });

  it('excludes the fleet-wide pools from the per-source list', async () => {
    renderTabOn('fetcher');

    await screen.findByRole('heading', { name: 'dfe-fetcher' });
    expect(screen.queryByText('Instance default')).not.toBeInTheDocument();
  });

  it('places no origin-bound card while the source is still loading', async () => {
    renderTabFor({ origin: 'receiver' }, { pending: true });

    // Neither may flash up and vanish once the engine says how the source arrives.
    await expect(
      screen.findByRole('heading', { name: 'dfe-fetcher' }, { timeout: 1500 }),
    ).rejects.toThrow();
    expect(
      screen.queryByRole('heading', { name: 'dfe-receiver routing' }),
    ).not.toBeInTheDocument();
  });

  it('gives a fetcher source only a fetcher that polls its family', async () => {
    // The catalogue's dfe-fetcher declares crates_io, okta and aws.
    renderTabFor({ origin: 'fetcher', sourceType: 'github' });

    expect(await screen.findByTestId('transform-slot')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'dfe-fetcher' }),
    ).not.toBeInTheDocument();
  });
});

describe('SourceProcessingTabContent by origin', () => {
  it('shows a fetcher source no receiver routing', async () => {
    renderTabOn('fetcher');

    expect(
      await screen.findByRole('heading', { name: 'dfe-fetcher' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'dfe-receiver routing' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('no rule')).not.toBeInTheDocument();
  });

  it('leads a fetcher source with its fetcher, ahead of the transform', async () => {
    renderTabOn('fetcher');

    const fetcher = await screen.findByRole('heading', { name: 'dfe-fetcher' });
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'dfe-receiver routing' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      fetcher.compareDocumentPosition(screen.getByTestId('transform-slot')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('keeps the receiver routing on a receiver source and drops the fetcher', async () => {
    renderTabOn('receiver');

    expect(
      await screen.findByRole('heading', { name: 'dfe-receiver routing' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'dfe-fetcher' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('transform-slot')).toBeInTheDocument();
  });
});

describe('SourceProcessingTabContent write outcomes', () => {
  const refused = (detail: string) => () =>
    HttpResponse.json({ detail }, { status: 409 });

  it("does not carry one source's deploy error to the next", async () => {
    server.use(
      http.post('/api/v1/apps/dfe-fetcher/instances', refused('pool is full')),
    );
    const user = userEvent.setup();
    const { rerender } = renderTabOn('fetcher');

    await user.click(await screen.findByRole('button', { name: /Deploy/ }));
    expect(await screen.findByText('pool is full')).toBeInTheDocument();
    rerender(<SourceProcessingTabContent source="another" />);

    await waitFor(() =>
      expect(screen.queryByText('pool is full')).not.toBeInTheDocument(),
    );
  });

  const FAILED = { error: 'not rendered' };
  const HELD = { review_required: true, pr_url: 'https://example.com/pr/1' };
  it.each([
    { button: /Deploy/, before: [], after: [SELECTED], answer: FAILED },
    { button: /Undeploy/, before: [SELECTED], after: [], answer: FAILED },
    { button: /Deploy/, before: [], after: [SELECTED], answer: HELD },
    { button: /Undeploy/, before: [SELECTED], after: [], answer: HELD },
  ])(
    'keeps what $button reported, bar a held one, once the card has changed state ($answer)',
    async ({ button, before, after, answer }) => {
      let instances: string[] = before;
      const reply = () => {
        instances = after;
        return HttpResponse.json({ changed: true, ...answer });
      };
      server.use(
        http.get('/api/v1/apps', () =>
          HttpResponse.json({
            items: [
              {
                service: 'dfe-fetcher',
                multiplicity: 'per_config',
                offered: true,
                source_types: ['crates_io'],
                file_sets: [],
                instances,
              },
            ],
          }),
        ),
        http.post('/api/v1/apps/dfe-fetcher/instances', reply),
        http.delete(`/api/v1/apps/dfe-fetcher/${SELECTED}`, reply),
      );
      const user = userEvent.setup();
      renderTabOn('fetcher');

      await user.click(await screen.findByRole('button', { name: button }));

      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: button }),
        ).not.toBeInTheDocument(),
      );
      if (answer === FAILED) {
        expect(screen.getByText('not rendered')).toBeInTheDocument();
      } else {
        expect(screen.queryByText('Opened for review')).not.toBeInTheDocument();
      }
    },
  );

  it('says why a routing sync failed', async () => {
    renderTabFor({ origin: 'receiver', name: 'syslog' });
    server.use(
      http.get('/api/v1/apps/dfe-receiver/default/routing', () =>
        HttpResponse.json({
          compiler: 'receiver',
          values_paths: {},
          drift: true,
          absent: false,
          compiled: RECEIVER_ROUTING_BLOCKS,
          deployed: {},
          etag: 'abc1234',
        }),
      ),
      http.post(
        '/api/v1/apps/dfe-receiver/default/routing/sync',
        refused('the values file moved'),
      ),
    );
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: /Sync routing/ }),
    );

    expect(
      await screen.findByText('the values file moved'),
    ).toBeInTheDocument();
  });
});
