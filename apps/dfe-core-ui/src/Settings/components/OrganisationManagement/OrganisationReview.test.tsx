import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { useCreateOrganisation } from '@/core/hooks/useCreateOrganisation';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { useDeleteOrganisation } from '@/Settings/hooks/organisations/useDeleteOrganisation';
import { useUpdateOrganisation } from '@/Settings/hooks/organisations/useUpdateOrganisation';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const done = vi.fn();
const PR = 'https://github.com/acme/deploy/pull/7';
const HELD = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };

const Create = () => {
  const { mutate } = useCreateOrganisation({ onSuccess: done });
  return (
    <button
      type="button"
      onClick={() => mutate({ name: 'acme', display_name: 'Acme' })}
    >
      Write
    </button>
  );
};

const Update = () => {
  const { mutate } = useUpdateOrganisation({
    org_name: 'acme',
    onSuccess: done,
  });
  return (
    <button type="button" onClick={() => mutate({ display_name: 'Acme' })}>
      Write
    </button>
  );
};

const Remove = () => {
  const { mutate } = useDeleteOrganisation({ onSuccess: done });
  return (
    <button type="button" onClick={() => mutate('acme')}>
      Write
    </button>
  );
};

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.clearAllMocks();
});
afterAll(() => server.close());

const writes = [
  {
    write: 'create',
    element: <Create />,
    detail:
      'The organisation is created. Hunts that name it keep their old tenant IDs until a reviewer accepts the change.',
  },
  {
    write: 'update',
    element: <Update />,
    detail:
      'The organisation is saved. Hunts that name it keep their old tenant IDs until a reviewer accepts the change.',
  },
  {
    write: 'delete',
    element: <Remove />,
    detail:
      'The organisation is deleted. Hunts that name it still read its tenant IDs until a reviewer accepts the change.',
  },
];

describe('an organisation write whose hunt changes are held', () => {
  it.each(writes)(
    'says the hunts wait after a $write that went through',
    async ({ element, detail }) => {
      const saved = () =>
        HttpResponse.json({ name: 'acme' }, { headers: HELD });
      server.use(
        http.post('/api/v1/orgs', saved),
        http.put('/api/v1/orgs/acme', saved),
        http.delete(
          '/api/v1/orgs/acme',
          () => new HttpResponse(null, { status: 204, headers: HELD }),
        ),
      );
      render(element, { wrapper });

      await userEvent.click(screen.getByRole('button', { name: 'Write' }));

      expect(
        await screen.findByText('Hunts naming acme are waiting for review'),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      // The organisation itself is written, so the caller carries on.
      await waitFor(() => expect(done).toHaveBeenCalled());
    },
  );
});
