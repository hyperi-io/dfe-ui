import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import {
  ADMIN_MOCKED_RESPONSE,
  server,
} from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { delay, http, HttpResponse } from 'msw';
import { type ComponentProps } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { SourceBuildDeployTabContent } from '.';

// jsdom can't load Ace.
vi.mock('@/core/components/AceEditor', () => ({ AceEditor: () => null }));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

type TProps = ComponentProps<typeof SourceBuildDeployTabContent>;

const built = {
  source_name: 'okta',
  version: '1.0.0',
  columns: [],
  ddl: { source_name: 'okta', create_table: '' },
};
const answer = (name: string, applied: boolean) => ({
  source_name: name,
  version: '1.0.0',
  dry_run: false,
  applied,
  review_required: false,
  statements_applied: 0,
  create_table: '',
});

const engine = () =>
  server.use(
    http.post('/api/v1/sources/:name/plan', ({ params }) =>
      HttpResponse.json({
        source_name: params.name,
        version: '1.0.0',
        ready: true,
      }),
    ),
    http.post('/api/v1/sources/:name/deploy', async ({ params }) => {
      await delay(50);
      return HttpResponse.json(
        answer(String(params.name), params.name !== 'refused'),
      );
    }),
  );

const tab = (props: Partial<TProps>) => (
  <SourceBuildDeployTabContent
    source_name="okta"
    source_version="1.0.0"
    build_result={built}
    deploy_result={null}
    {...props}
  />
);

const renderTab = (props: Partial<TProps> = {}) =>
  render(tab(props), {
    wrapper: buildTestWrapper()
      .withTheme()
      .withReactQuery()
      .withWrapper(({ children }) => <App>{children}</App>).wrapper,
  });

const deployFromPlan = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: /^Deploy/ }));
  await screen.findByText('Review Deploy Plan');
  const buttons = screen.getAllByRole('button', { name: /^Deploy/ });
  await user.click(buttons.at(-1) as HTMLElement);
};

describe('SourceBuildDeployTabContent', () => {
  it.each([
    {
      state: 'a build that found errors',
      props: {
        build_result: { ...built, validation_errors: ['unknown type Strin'] },
      },
      text: 'unknown type Strin',
    },
    {
      state: 'a deploy that did not apply',
      props: { deploy_result: answer('okta', false) },
      text: 'Deploy did not apply',
    },
    {
      state: 'a rejected deploy after one that applied',
      props: {
        deploy_result: { ...answer('okta', true), refused: 'not taken' },
      },
      text: 'Deploy did not apply',
    },
    {
      state: 'a held deploy with no build record',
      props: {
        build_result: null,
        deploy_result: { ...answer('okta', false), review_required: true },
      },
      text: 'okta is waiting for review',
    },
  ])('shows $state', async ({ props, text }) => {
    renderTab(props);

    expect(await screen.findByText(text)).toBeInTheDocument();
    // The control beside the state is offered only while nothing is applied.
    const deploy = await screen.findByRole('button', { name: /^Deploy/ });
    expect(deploy.classList.contains('hidden')).toBe(
      text === 'okta is waiting for review',
    );
  });

  it('offers no build to a reader without source:deploy', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.me.get.success({
        mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions: [] },
      }),
    );
    renderTab({ build_result: null });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Build/ })).toBeDisabled(),
    );
  });

  it('stays open through a deploy that does not apply, and plans afresh after', async () => {
    engine();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post('/api/v1/sources/:name/deploy', async () => {
        await held;
        return HttpResponse.json(answer('refused', false));
      }),
    );
    const onDeploySuccess = vi.fn();
    const user = userEvent.setup();
    renderTab({ source_name: 'refused', onSuccess: { onDeploySuccess } });

    await deployFromPlan(user);
    // A running deploy keeps its drawer.
    const close = screen.getByRole('button', { name: 'Close' });
    await waitFor(() => expect(close).toBeDisabled());
    await user.click(close);
    release();

    expect(
      await screen.findByText('Unable to apply changes'),
    ).toBeInTheDocument();
    expect(onDeploySuccess).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    // jsdom never ends the icon's leave motion, so the name can keep "loading".
    await user.click(await screen.findByRole('button', { name: /Deploy/ }));

    expect(await screen.findByText('Review Deploy Plan')).toBeInTheDocument();
    expect(screen.queryByText('Unable to apply changes')).toBeNull();
  }, 20_000);

  it.each([
    {
      left: 'apps behind',
      answered: { apps_sync_error: 'the deploy repo refused the push' },
      text: 'the deploy repo refused the push',
    },
    {
      left: 'a restart to run',
      answered: { restart_required: ['docker restart dfe-loader'] },
      text: 'docker restart dfe-loader',
    },
    {
      left: 'a view it skipped',
      answered: { views_skipped: ['ecs'] },
      text: 'A table already holds the view name for: ecs',
    },
  ])(
    'says so when an applied deploy leaves $left',
    async ({ answered, text }) => {
      engine();
      server.use(
        http.post('/api/v1/sources/:name/deploy', () =>
          HttpResponse.json({ ...answer('okta', true), ...answered }),
        ),
      );
      const user = userEvent.setup();
      renderTab();

      await deployFromPlan(user);

      expect(await screen.findByText(text)).toBeInTheDocument();
    },
    20_000,
  );

  it("keeps one source's deploy answer off the next", async () => {
    engine();
    const onDeploySuccess = vi.fn();
    const user = userEvent.setup();
    const { rerender } = renderTab({ onSuccess: { onDeploySuccess } });

    await deployFromPlan(user);
    await waitFor(() => expect(onDeploySuccess).toHaveBeenCalled());
    rerender(tab({ source_name: 'github' }));
    await user.click(await screen.findByRole('button', { name: /^Deploy/ }));

    expect(await screen.findByText('Review Deploy Plan')).toBeInTheDocument();
    expect(screen.queryByText(/Successfully applied/)).toBeNull();
  }, 20_000);
});
