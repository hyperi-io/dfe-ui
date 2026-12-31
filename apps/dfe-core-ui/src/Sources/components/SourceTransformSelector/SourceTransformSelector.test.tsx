import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { SourceTransformSelector } from '.';
import {
  server,
  SYSLOG_ON_VRL,
  TRANSFORM_APPS_WITH_ELASTIC,
} from './SourceTransformSelector.mocks';

// The deployed instance's own panels are covered where they live; this is about
// the choice above them, and rendering them here would pull in four more calls.
vi.mock(
  '@/Sources/components/ViewSourceTabs/SourceProcessingTabContent/AppInstancePanels',
  () => ({
    AppInstancePanels: () => <div data-testid="instance-panels" />,
  }),
);

// jsdom has no IntersectionObserver, and the catalogue the variant select reads pages on one.
class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

const renderSelector = (
  onSourceUpdated?: () => void,
  sourceDetail = SYSLOG_ON_VRL,
  stale = false,
) => {
  // The write reads the source again before it goes.
  server.use(
    http.get('/api/v1/sources/syslog/versions/1.0.0', () =>
      HttpResponse.json(sourceDetail),
    ),
  );
  return render(
    <SourceTransformSelector
      source="syslog"
      sourceDetail={sourceDetail}
      stale={stale}
      onSourceUpdated={onSourceUpdated}
    />,
    { wrapper },
  );
};

/** syslog on vrl, still naming a variant from an earlier move. */
const withStoredVariant = (variant: string): TSourceVersionDetail => ({
  ...SYSLOG_ON_VRL,
  version: {
    ...SYSLOG_ON_VRL.version,
    transform: {
      engine: 'vrl',
      config_file: 'vrl.yaml',
      env: {},
      files: [],
      variant,
    },
  },
});

/** The dialog has heard from the catalogue once its button stops loading. */
const settled = () =>
  waitFor(() =>
    expect(
      screen.getByRole('button', { name: /Switch transform$/ }),
    ).not.toHaveClass('ant-btn-loading'),
  );

const confirmSwitch = async (user: ReturnType<typeof userEvent.setup>) => {
  await settled();
  await user.click(screen.getByRole('button', { name: /Switch transform$/ }));
};

/** Captures the source write, or null when none was made. */
const captureWrite = () => {
  const captured: { body: Record<string, unknown> | null } = { body: null };
  server.use(
    http.put('/api/v1/sources/syslog', async ({ request }) => {
      captured.body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        source: 'syslog',
        message: 'updated',
        current: '2.0.0',
        versions: ['1.0.0', '2.0.0'],
      });
    }),
  );
  return captured;
};

describe('SourceTransformSelector', () => {
  it('states the constraint and marks the deployed engine as the choice', async () => {
    renderSelector();

    expect(
      await screen.findByText(/One transform per source/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('radio', { name: /dfe-transform-vrl/ }),
    ).toBeChecked();
    expect(
      screen.getByRole('radio', { name: /dfe-transform-vector/ }),
    ).not.toBeChecked();
    expect(screen.getByTestId('instance-panels')).toBeInTheDocument();
  });

  it('refuses an engine this deployment does not offer, and says why on it', async () => {
    renderSelector();

    const elastic = await screen.findByRole('radio', {
      name: /dfe-transform-elastic/,
    });
    expect(elastic).toBeDisabled();
    expect(
      screen.getByText('This deployment does not offer it in its profile.'),
    ).toBeInTheDocument();
  });

  it('names both ends of the switch before it is made', async () => {
    const user = userEvent.setup();
    renderSelector();

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Switch the transform for syslog');
    expect(dialog).toHaveTextContent(
      'dfe-transform-vector takes over from dfe-transform-vrl',
    );
    // Cancelling leaves the source on the engine it had.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: /dfe-transform-vrl/ }),
      ).toBeChecked(),
    );
  });

  it('writes the switch to the source, not to the app', async () => {
    const user = userEvent.setup();
    const write = captureWrite();
    const onSourceUpdated = vi.fn();
    renderSelector(onSourceUpdated);

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );
    await confirmSwitch(user);

    await waitFor(() => expect(onSourceUpdated).toHaveBeenCalledTimes(1));
    expect(write.body?.transform).toEqual({
      engine: 'vector',
      // vector runs no compiled-in programs, so it takes no variant.
      variant: null,
      config_file: 'vrl.yaml',
      files: [],
    });
    // The whole source is rewritten, so the rest of the definition rides along.
    expect(write.body?.match).toEqual({
      field: 'event.dataset',
      operator: 'equals',
      value: 'syslog',
    });
  });

  it.each([
    {
      origin: 'an expression',
      version: { match: null, when: '_.kind == "a"' },
      sent: { match: null, when: '_.kind == "a"' },
    },
    {
      origin: "the customer's own pipeline",
      version: {
        origin: 'external' as const,
        match: null,
        external: {
          credential_ref: 'vault:kv/ingest',
          org: 'acme',
          allowed_org_ids: ['1'],
          allowed_sources: ['10.0.0.0/8'],
        },
      },
      sent: {
        match: null,
        external: {
          credential_ref: 'vault:kv/ingest',
          org: 'acme',
          allowed_org_ids: ['1'],
          allowed_sources: ['10.0.0.0/8'],
        },
      },
    },
  ])('writes back a source fed by $origin', async ({ version, sent }) => {
    const user = userEvent.setup();
    const write = captureWrite();
    const onSourceUpdated = vi.fn();
    renderSelector(onSourceUpdated, {
      ...SYSLOG_ON_VRL,
      version: { ...SYSLOG_ON_VRL.version, ...version },
    });

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );
    await confirmSwitch(user);

    await waitFor(() => expect(onSourceUpdated).toHaveBeenCalledTimes(1));
    expect(write.body).toMatchObject(sent);
  });

  it('writes a fetcher back as stored, whatever its config would parse to', async () => {
    // Larger than the editor's limit, so parsing the form's text would refuse it.
    const fetcher = {
      source_type: 'crates_io',
      topic: 'own' as const,
      config: { note: 'x'.repeat(70 * 1024) },
      org: 'acme',
    };
    const captured = captureWrite();
    const user = userEvent.setup();
    renderSelector(undefined, {
      ...SYSLOG_ON_VRL,
      version: {
        ...SYSLOG_ON_VRL.version,
        origin: 'fetcher',
        match: null,
        fetcher,
      },
    });

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );
    await confirmSwitch(user);

    await waitFor(() => expect(captured.body).not.toBeNull());
    expect(captured.body?.fetcher).toEqual(fetcher);
  });

  it('writes nothing over a source changed since it was shown', async () => {
    const captured = captureWrite();
    const user = userEvent.setup();
    renderSelector();
    server.use(
      http.get('/api/v1/sources/syslog/versions/1.0.0', () =>
        HttpResponse.json({ ...SYSLOG_ON_VRL, description: 'theirs' }),
      ),
    );

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );
    await confirmSwitch(user);

    expect(
      await screen.findByText(/changed since you opened it/),
    ).toBeInTheDocument();
    expect(captured.body).toBeNull();

    // The refusal read the newer source, which must not pass for the one the dialog opened on.
    await confirmSwitch(user);
    expect(
      await screen.findByText(/changed since you opened it/),
    ).toBeInTheDocument();
    expect(captured.body).toBeNull();
  });

  it('offers no switch while the last read of the source failed', async () => {
    renderSelector(undefined, SYSLOG_ON_VRL, true);

    expect(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    ).toBeDisabled();
  });

  it('offers no switch from a version that is not the current one', async () => {
    renderSelector(undefined, {
      ...SYSLOG_ON_VRL,
      current: '2.0.0',
      versions: ['1.0.0', '2.0.0'],
    });

    expect(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    ).toBeDisabled();
    expect(
      screen.getByText(/Switch it from the current version, 2\.0\.0\./),
    ).toBeInTheDocument();
  });

  it.each([
    { status: 409, offeredAgain: false },
    { status: 422, offeredAgain: false },
    { status: 503, offeredAgain: true },
  ])(
    'offers an engine again after a $status: $offeredAgain',
    async ({ status, offeredAgain }) => {
      const user = userEvent.setup();
      server.use(
        http.put('/api/v1/sources/syslog', () =>
          HttpResponse.json(
            { title: 'Error', code: 'no', detail: 'the engine said no' },
            { status },
          ),
        ),
      );
      renderSelector();

      await user.click(
        await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
      );
      await confirmSwitch(user);
      await screen.findAllByText('the engine said no');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      const option = screen.getByRole('radio', {
        name: /dfe-transform-vector/,
      });
      expect(option.hasAttribute('disabled')).toBe(!offeredAgain);
    },
  );

  it('says when the apps did not follow the switch', async () => {
    const user = userEvent.setup();
    server.use(
      http.put('/api/v1/sources/syslog', () =>
        HttpResponse.json({
          source: 'syslog',
          current: '2.0.0',
          versions: ['1.0.0', '2.0.0'],
          apps_sync_error: 'the deploy repo refused the push',
        }),
      ),
    );
    renderSelector();

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );
    await confirmSwitch(user);

    expect(
      await screen.findByText('the deploy repo refused the push'),
    ).toBeInTheDocument();
  });

  it('says the switch awaits review and keeps showing the deployed engine', async () => {
    const user = userEvent.setup();
    server.use(
      http.put('/api/v1/sources/syslog', () =>
        HttpResponse.json({
          source: 'syslog',
          message: 'updated',
          current: '2.0.0',
          versions: ['1.0.0', '2.0.0'],
          review_required: true,
          pr_url: 'https://github.com/acme/deploy/pull/9',
        }),
      ),
    );
    const onSourceUpdated = vi.fn();
    renderSelector(onSourceUpdated);

    await user.click(
      await screen.findByRole('radio', { name: /dfe-transform-vector/ }),
    );
    await confirmSwitch(user);

    expect(
      await screen.findByText('Switch to dfe-transform-vector awaiting review'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', 'https://github.com/acme/deploy/pull/9');
    expect(onSourceUpdated).not.toHaveBeenCalled();
    expect(
      screen.getByRole('radio', { name: /dfe-transform-vrl/ }),
    ).toBeChecked();
  });

  it('offers no deploy or undeploy on a transform', async () => {
    renderSelector();

    await screen.findByText('dfe-transform-vrl');
    expect(
      screen.queryByRole('button', { name: /Deploy/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Undeploy/ }),
    ).not.toBeInTheDocument();
  });

  describe('variant', () => {
    const OKTA = 'filebeat.okta.default';

    const switchTo = async (
      user: ReturnType<typeof userEvent.setup>,
      app: RegExp,
    ) => {
      await user.click(await screen.findByRole('radio', { name: app }));
      return screen.findByRole('dialog');
    };

    beforeEach(() => {
      server.use(
        API_CONFIG_MOCKS.apps.default.get.success({
          mockedResponse: TRANSFORM_APPS_WITH_ELASTIC,
        }),
      );
    });

    it('refuses to move a source onto elastic without a variant', async () => {
      const user = userEvent.setup();
      const write = captureWrite();
      const onSourceUpdated = vi.fn();
      renderSelector(onSourceUpdated);

      await switchTo(user, /dfe-transform-elastic/);
      expect(await screen.findByLabelText(/^Variant/)).toBeInTheDocument();
      await confirmSwitch(user);

      expect(
        await screen.findByText('Variant is required'),
      ).toBeInTheDocument();
      expect(write.body).toBeNull();
      expect(onSourceUpdated).not.toHaveBeenCalled();
    });

    it('writes the variant picked from the catalogue', async () => {
      const user = userEvent.setup();
      const write = captureWrite();
      const onSourceUpdated = vi.fn();
      renderSelector(onSourceUpdated);

      await switchTo(user, /dfe-transform-elastic/);
      await user.click(await screen.findByLabelText(/^Variant/));
      await user.click(await screen.findByTitle(`Okta system log (${OKTA})`));
      await confirmSwitch(user);

      await waitFor(() => expect(onSourceUpdated).toHaveBeenCalledTimes(1));
      expect(write.body?.transform).toMatchObject({
        engine: 'elastic',
        variant: OKTA,
      });
    });

    it.each([
      {
        case: 'onto elastic keeps the stored variant',
        app: /dfe-transform-elastic/,
        written: { engine: 'elastic', variant: OKTA },
      },
      {
        case: 'onto vector clears it, vector runs no programs',
        app: /dfe-transform-vector/,
        written: { engine: 'vector', variant: null },
      },
    ])('a switch $case', async ({ app, written }) => {
      const user = userEvent.setup();
      const write = captureWrite();
      const onSourceUpdated = vi.fn();
      renderSelector(onSourceUpdated, withStoredVariant(OKTA));

      const dialog = await switchTo(user, app);
      await settled();
      if (written.variant) {
        expect(dialog).toHaveTextContent(OKTA);
      } else {
        expect(screen.queryByLabelText(/^Variant/)).not.toBeInTheDocument();
      }
      await confirmSwitch(user);

      await waitFor(() => expect(onSourceUpdated).toHaveBeenCalledTimes(1));
      expect(write.body?.transform).toMatchObject(written);
    });

    it('keeps the stored variant and says why when the catalogue cannot be read', async () => {
      const user = userEvent.setup();
      server.use(API_CONFIG_MOCKS.sources.catalogue.get.error({ status: 503 }));
      const write = captureWrite();
      const onSourceUpdated = vi.fn();
      renderSelector(onSourceUpdated, withStoredVariant(OKTA));

      await switchTo(user, /dfe-transform-elastic/);
      expect(
        await screen.findByText(
          'Could not read the source catalogue, so the variant stays as it is',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText(/^Variant/)).not.toBeInTheDocument();
      await confirmSwitch(user);

      await waitFor(() => expect(onSourceUpdated).toHaveBeenCalledTimes(1));
      expect(write.body?.transform).toMatchObject({
        engine: 'elastic',
        variant: OKTA,
      });
    });
  });
});
