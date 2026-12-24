import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useSystemDeploymentStore } from '@/core/stores/system/systemDeploymentStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { DeleteSourceModal } from '.';

const PR = 'https://github.com/acme/deploy/pull/7';
const answer = (body: object) =>
  http.delete('/api/v1/sources/okta', () => HttpResponse.json(body));

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.system.deployment.get.success(),
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useSystemDeploymentStore.getState().reset();
});
afterAll(() => server.close());

const WITH_TOPICS =
  /^Its topics go too, along with any events sent but not loaded yet\. The ClickHouse table and its rows stay, but DFE Throughput stops counting them\.$/;
const WITHOUT_TOPICS = /^The ClickHouse table and its rows stay/;

const confirmDelete = async (
  onSuccess: () => void,
  warning: RegExp = WITH_TOPICS,
) => {
  const user = userEvent.setup();
  const { wrapper } = buildTestWrapper().withTheme().withReactQuery();
  render(<DeleteSourceModal source="okta" onSuccess={onSuccess} />, {
    wrapper,
  });
  await user.click(
    await screen.findByRole(
      'button',
      { name: 'Delete okta' },
      { timeout: 5000 },
    ),
  );
  expect(await screen.findByText(warning)).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
};

describe('DeleteSourceModal', () => {
  it('tells the operator the delete awaits review and leaves the source selected', async () => {
    server.use(
      answer({
        source: 'okta',
        message: 'deleted',
        review_required: true,
        pr_url: PR,
        review_branch: 'dfe/review/okta',
      }),
    );
    const onSuccess = vi.fn();

    await confirmDelete(onSuccess);

    expect(
      await screen.findByText(
        'Delete of okta awaiting review',
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/stays in the list/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('hands over to the caller when the delete went through', async () => {
    server.use(
      answer({ source: 'okta', message: 'deleted', review_required: false }),
      http.get('/api/v1/system/deployment', () =>
        HttpResponse.json({ transports: { available: ['direct'] } }),
      ),
    );
    const onSuccess = vi.fn();

    await confirmDelete(onSuccess, WITHOUT_TOPICS);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce(), {
      timeout: 5000,
    });
    expect(screen.queryByText(/awaiting review/)).toBeNull();
  });
});
