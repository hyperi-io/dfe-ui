import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { problem } from '@/core/utils/test-utils/problem';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { SourceFlowTabContent } from '.';
import { server } from './SourceFlowTabContent.mocks';

const { details } = vi.hoisted(() => ({
  details: { isMetaSchemaDefined: true, isDeployed: true },
}));

vi.mock('@/Sources/contexts/SourceDetailsContext', () => ({
  useSourceDetailsContext: () => details,
}));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

describe('SourceFlowTabContent', () => {
  it('draws the three stages a record travels', async () => {
    render(<SourceFlowTabContent source="source" />, { wrapper });

    expect(await screen.findByText('Input')).toBeInTheDocument();
    expect(screen.getByText('Transform')).toBeInTheDocument();
    expect(screen.getByText('Output')).toBeInTheDocument();
    expect(
      screen.getByText('Receiver match: tags.collector.type equals source'),
    ).toBeInTheDocument();
    expect(screen.getByText('dfe-transform-vrl-source')).toBeInTheDocument();
  });

  it('names what carries records on the edge rather than in the gap', async () => {
    render(<SourceFlowTabContent source="source" />, { wrapper });

    expect(
      await screen.findByRole('img', { name: 'Carried on kafka source_land' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Carried on kafka source_load' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('kafka source_land')).not.toBeInTheDocument();
  });

  it('names what the loader reads on the one arrow left with Transform hidden', async () => {
    details.isDeployed = false;
    render(<SourceFlowTabContent source="source" />, { wrapper });

    expect(
      await screen.findByRole('img', { name: 'Carried on kafka source_load' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('img', { name: 'Carried on kafka source_land' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Transform')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    details.isDeployed = true;
  });

  it.each([
    { role: 'a deployment reader', permissions: undefined, links: 1 },
    { role: 'a reader without deployment:read', permissions: [], links: 0 },
  ])(
    'links $role to Processing $links times',
    async ({ permissions, links }) => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: {
            ...ADMIN_MOCKED_RESPONSE,
            ...(permissions ? { permissions } : {}),
          },
        }),
      );
      const client = buildTestWrapper().withTheme().withReactQuery();
      render(<SourceFlowTabContent source="source" />, {
        wrapper: client.wrapper,
      });

      await screen.findByText('Transform');
      await waitFor(() => expect(client.queryClient?.isFetching()).toBe(0));
      await waitFor(() =>
        expect(screen.queryAllByRole('link')).toHaveLength(links),
      );
    },
  );

  it('shows the engine as the owner of a derived stage', async () => {
    render(<SourceFlowTabContent source="source" />, { wrapper });

    expect(await screen.findByText('engine-owned')).toBeInTheDocument();
  });

  it('shows a refused flow in the engine own words', async () => {
    server.use(
      API_CONFIG_MOCKS.sources.sourceFlow.get.error({
        mockedResponse: problem(
          422,
          'flow_error',
          "source 'source' is on the direct transport, but dfe-archiver carries only bus",
        ),
      }),
    );

    render(<SourceFlowTabContent source="source" />, { wrapper });

    expect(
      await screen.findByText(/dfe-archiver carries only bus/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Input')).not.toBeInTheDocument();
  });

  it.each([
    [403, 'source:read is not granted'],
    [500, 'the flow resolver failed'],
  ])(
    'says the flow is not readable when the engine answers %i',
    async (status, message) => {
      server.use(
        API_CONFIG_MOCKS.sources.sourceFlow.get.error({
          mockedResponse: problem(status, 'error', message),
          status,
        }),
      );

      render(<SourceFlowTabContent source="source" />, { wrapper });

      expect(
        await screen.findByText('The flow is not readable'),
      ).toBeInTheDocument();
      expect(screen.getByText(message)).toBeInTheDocument();
    },
  );
});
