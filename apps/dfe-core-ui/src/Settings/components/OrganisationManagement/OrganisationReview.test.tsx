import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useCreateOrganisation } from '@/core/hooks/useCreateOrganisation';
import type { TOrganisationListSummary } from '@/core/hooks/useFetchInfiniteFilteredOrganisations/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CreateOrganisationDrawer } from '@/Settings/components/OrganisationManagement/CreateOrganisationDrawer';
import { DeleteOrganisationModal } from '@/Settings/components/OrganisationManagement/DeleteOrganisationModal';
import { EditOrganisationDrawer } from '@/Settings/components/OrganisationManagement/EditOrganisationDrawer';
import { EnableDisableOrganisation } from '@/Settings/components/OrganisationManagement/EnableDisableOrganisation';
import { useDeleteOrganisation } from '@/Settings/hooks/organisations/useDeleteOrganisation';
import { useUpdateOrganisation } from '@/Settings/hooks/organisations/useUpdateOrganisation';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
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

vi.mock('@/core/components/RbacProtected/hooks/useRbac', () => ({
  useRbac: () => ({ isAuthorized: true, isLoading: false, isError: false }),
}));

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

const ACME = {
  name: 'acme',
  display_name: 'Acme',
  org_ids: ['acme'],
  enabled: true,
  created_at: '',
  updated_at: '',
} as TOrganisationListSummary;

type User = ReturnType<typeof userEvent.setup>;

const click = async (user: User, name: string | RegExp) =>
  user.click(await screen.findByRole('button', { name }));

const screens: {
  write: string;
  element: ReactNode;
  submit: (user: User) => Promise<void>;
}[] = [
  {
    write: 'create',
    element: <CreateOrganisationDrawer />,
    submit: async (user) => {
      await click(user, /Configure New Organisation/);
      await user.type(await screen.findByPlaceholderText('Enter name'), 'acme');
      await user.type(
        screen.getByPlaceholderText('Enter display name'),
        'Acme',
      );
      await click(user, 'Save');
    },
  },
  {
    write: 'update',
    element: <EditOrganisationDrawer organisation={ACME} />,
    submit: async (user) => {
      await click(user, 'Edit Acme');
      await click(user, 'Save');
    },
  },
  {
    write: 'delete',
    element: <DeleteOrganisationModal org_name="acme" display_name="Acme" />,
    submit: async (user) => {
      await click(user, 'Delete Acme');
      await user.type(await screen.findByLabelText('Your password'), 'pw');
      await click(user, 'Delete');
    },
  },
  {
    write: 'disable',
    element: (
      <EnableDisableOrganisation org_name="acme" display_name="Acme" enabled />
    ),
    submit: async (user) => {
      await click(user, 'Disable Acme');
      await user.type(await screen.findByLabelText('Your password'), 'pw');
      await click(user, 'Disable');
    },
  },
  {
    write: 'enable',
    element: (
      <EnableDisableOrganisation
        org_name="acme"
        display_name="Acme"
        enabled={false}
      />
    ),
    submit: async (user) => {
      await click(user, 'Enable Acme');
      await user.type(await screen.findByLabelText('Your password'), 'pw');
      await click(user, 'Confirm');
    },
  },
];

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

  it.each(screens)(
    'shows one notice after a $write',
    async ({ element, submit }) => {
      const saved = () =>
        HttpResponse.json({ name: 'acme' }, { headers: HELD });
      server.use(
        API_CONFIG_MOCKS.auth.reauth.post.success(),
        http.get('/api/v1/auth/accounts', () =>
          HttpResponse.json({
            items: [],
            total_size: 0,
            next_page_token: null,
          }),
        ),
        http.post('/api/v1/orgs', saved),
        http.put('/api/v1/orgs/acme', saved),
        http.delete(
          '/api/v1/orgs/acme',
          () => new HttpResponse(null, { status: 204, headers: HELD }),
        ),
      );
      render(element, { wrapper });

      await submit(userEvent.setup());

      expect(
        await screen.findByText(
          'Hunts naming acme are waiting for review',
          {},
          { timeout: 5000 },
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/successfully|^Acme (enabled|disabled)$/),
      ).toBeNull();
    },
  );
});

describe('an organisation save the apps did not get', () => {
  const saves = screens.filter(({ write }) =>
    ['update', 'disable', 'enable'].includes(write),
  );
  const answer = async (
    { element, submit }: (typeof screens)[number],
    apps: Record<string, unknown>,
  ) => {
    server.use(
      API_CONFIG_MOCKS.auth.reauth.post.success(),
      http.get('/api/v1/auth/accounts', () =>
        HttpResponse.json({ items: [], total_size: 0, next_page_token: null }),
      ),
      http.put('/api/v1/orgs/acme', () =>
        HttpResponse.json({ ...ACME, ...apps }),
      ),
    );
    render(element, { wrapper });
    await submit(userEvent.setup());
  };
  const SUCCESS = /successfully|^Acme (enabled|disabled)$/;

  describe.each(saves)('after a $write', (screenCase) => {
    it.each([
      [
        'apps_sync_error',
        { apps_sync_error: 'The deploy repo is busy' },
        'Organisation acme saved, but the apps did not follow',
        'The deploy repo is busy',
      ],
      [
        'restart_required',
        { restart_required: ['docker compose restart dfe-receiver'] },
        'Organisation acme saved. These apps need a restart to read it',
        'docker compose restart dfe-receiver',
      ],
    ])('shows %s, and no success', async (_field, apps, title, detail) => {
      await answer(screenCase, apps);

      expect(
        await screen.findByText(title, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(screen.queryByText(SUCCESS)).toBeNull();
    });

    it('shows neither on a clean save', async () => {
      await answer(screenCase, { apps_sync_error: null, restart_required: [] });

      expect(
        await screen.findByText(SUCCESS, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/did not follow|need a restart/)).toBeNull();
    });
  });
});
