import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useCreateOrganisation } from '@/core/hooks/useCreateOrganisation';
import type { TOrganisationListSummary } from '@/core/hooks/useFetchInfiniteFilteredOrganisations/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CreateOrganisationDrawer } from '@/Settings/components/OrganisationManagement/CreateOrganisationDrawer';
import { DeleteOrganisationModal } from '@/Settings/components/OrganisationManagement/DeleteOrganisationModal';
import { EditOrganisationDrawer } from '@/Settings/components/OrganisationManagement/EditOrganisationDrawer';
import { EnableDisableOrganisation } from '@/Settings/components/OrganisationManagement/EnableDisableOrganisation';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useDeleteOrganisation } from '@/Settings/hooks/organisations/useDeleteOrganisation';
import { useUpdateOrganisation } from '@/Settings/hooks/organisations/useUpdateOrganisation';
import { useQuery } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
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
  // jsdom never ends an animation, so a closing drawer would keep its form.
  .withWrapper(({ children }) => (
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>{children}</App>
    </ConfigProvider>
  ));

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

  const DONE: Record<string, string> = {
    update: 'saved',
    disable: 'disabled',
    enable: 'enabled',
  };

  describe.each(saves)('after a $write', (screenCase) => {
    const did = `Organisation Acme ${DONE[screenCase.write]}`;

    it.each([
      [
        'apps_sync_error',
        { apps_sync_error: 'The deploy repo is busy' },
        `${did}, but the apps did not follow`,
        'The deploy repo is busy',
      ],
      [
        'restart_required',
        { restart_required: ['docker compose restart dfe-receiver'] },
        `${did}. These apps need a restart to read it`,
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

const BUSY = { apps_sync_error: 'The deploy repo is busy' };
const CLEAN = { apps_sync_error: null, restart_required: [] };
const RECEIVER = 'docker compose restart dfe-receiver';
const LOADER = 'docker compose restart dfe-loader';

const Saves = () => {
  const acme = useUpdateOrganisation({ org_name: 'acme', onSuccess: done });
  const globex = useUpdateOrganisation({ org_name: 'globex', onSuccess: done });
  return (
    <>
      <button
        type="button"
        onClick={() => acme.mutate({ org_ids: ['acme'], enabled: true })}
      >
        Save acme
      </button>
      <button type="button" onClick={() => globex.mutate({ enabled: false })}>
        Disable globex
      </button>
      <EditOrganisationDrawer organisation={ACME} />
    </>
  );
};

describe('the notice for what organisation saves left undone', () => {
  const answers: Record<string, unknown>[] = [];
  const notices = () =>
    [
      ...document.querySelectorAll<HTMLElement>('.ant-notification-notice'),
    ].filter((notice) =>
      /did not follow|need a restart/.test(notice.textContent ?? ''),
    );
  const start = () => {
    answers.length = 0;
    server.use(
      http.put('/api/v1/orgs/:name', ({ params }) =>
        HttpResponse.json({
          ...ACME,
          ...(params.name === 'globex' && {
            name: 'globex',
            display_name: 'Globex',
          }),
          ...answers.shift(),
        }),
      ),
    );
    render(<Saves />, { wrapper });
    return userEvent.setup();
  };
  const save = async (
    user: User,
    button: string,
    apps: Record<string, unknown>,
  ) => {
    const before = done.mock.calls.length;
    answers.push(apps);
    await click(user, button);
    await waitFor(() => expect(done).toHaveBeenCalledTimes(before + 1));
  };
  const reads = async (count: number, shows: string[], hides: string[]) => {
    await waitFor(() => {
      expect(notices()).toHaveLength(count);
      const text = notices()
        .map((notice) => notice.textContent)
        .join(' ');
      shows.forEach((part) => expect(text.split(part)).toHaveLength(2));
      hides.forEach((part) => expect(text).not.toContain(part));
    });
  };

  it.each([
    {
      after: 'a failed save and then a clean one',
      steps: [
        ['Save acme', BUSY],
        ['Save acme', CLEAN],
      ],
      count: 0,
      shows: [],
      hides: [],
    },
    {
      after: 'two failed saves',
      steps: [
        ['Save acme', { apps_sync_error: 'first reason' }],
        ['Save acme', { apps_sync_error: 'second reason' }],
      ],
      count: 1,
      shows: ['second reason'],
      hides: ['first reason'],
    },
    {
      after: 'two saves that name commands',
      steps: [
        ['Save acme', { restart_required: [RECEIVER] }],
        ['Save acme', { restart_required: [RECEIVER, LOADER] }],
      ],
      count: 1,
      shows: [
        'Organisation Acme saved. These apps need a restart to read it',
        RECEIVER,
        LOADER,
      ],
      hides: [],
    },
    {
      after: 'a failed save with a command and then a clean one',
      steps: [
        ['Save acme', { ...BUSY, restart_required: [RECEIVER] }],
        ['Save acme', CLEAN],
      ],
      count: 1,
      shows: [
        'Organisation Acme saved. These apps need a restart to read it',
        RECEIVER,
      ],
      hides: ['did not follow', 'busy'],
    },
    {
      after: 'commands from two organisations',
      steps: [
        ['Save acme', { restart_required: [RECEIVER] }],
        ['Disable globex', { restart_required: [LOADER] }],
      ],
      count: 1,
      shows: [
        'These apps need a restart to read the organisation changes',
        RECEIVER,
        LOADER,
      ],
      hides: ['Organisation Acme', 'Organisation Globex'],
    },
  ] as const)('reads right after $after', async (row) => {
    const user = start();

    for (const [button, apps] of row.steps) {
      await save(user, button, apps);
    }

    await reads(row.count, [...row.shows], [...row.hides]);
  });

  it('keeps the notice on screen until it is closed', async () => {
    const user = start();
    await save(user, 'Save acme', BUSY);
    await reads(1, ['did not follow'], []);

    // antd closes a notice after 4.5 seconds unless told not to.
    await new Promise((resolve) => setTimeout(resolve, 5500));

    expect(notices()).toHaveLength(1);
  }, 15_000);

  it('does not bring back the commands a person closed', async () => {
    const user = start();
    await save(user, 'Save acme', { restart_required: [RECEIVER] });
    await reads(1, [RECEIVER], []);
    await user.click(
      within(notices()[0] as HTMLElement).getByRole('button', {
        name: 'Close',
      }),
    );
    await reads(0, [], []);

    await save(user, 'Save acme', { restart_required: [LOADER] });

    await reads(1, [LOADER], [RECEIVER]);
  });

  const openDrawer = async (user: User) => {
    await click(user, 'Edit Acme');
    await screen.findByRole('dialog');
  };
  const closeDrawer = (user: User) =>
    user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Close',
      }),
    );

  it.each([
    {
      form: 'a sync error',
      apps: BUSY,
      part: 'The deploy repo is busy',
      then: [LOADER],
    },
    {
      form: 'restart commands',
      apps: { restart_required: [RECEIVER] },
      part: RECEIVER,
      then: [RECEIVER, LOADER],
    },
  ])(
    'steps aside for a drawer form and comes back with $form',
    async ({ apps, part, then }) => {
      const user = start();
      await save(user, 'Save acme', apps);
      await reads(1, [part], []);

      await openDrawer(user);
      await reads(0, [], []);
      await closeDrawer(user);
      await reads(1, [part], []);

      // Stepping aside is not a person closing it, so later saves add to it.
      await save(user, 'Save acme', { restart_required: [LOADER] });
      await reads(1, then, []);
    },
  );

  it('holds a notice that arrives while a drawer form is open', async () => {
    const user = start();
    await openDrawer(user);

    await save(user, 'Disable globex', BUSY);
    await reads(0, [], []);
    await closeDrawer(user);

    await reads(1, ['Organisation Globex disabled, but the apps'], []);
  });

  it.each([
    { edited: 'the IDs', field: /Organisation IDs/, typed: 'two,', count: 0 },
    { edited: 'the name alone', field: /Display Name/, typed: '2', count: 1 },
  ])(
    'leaves $count after a clean drawer save of $edited',
    async ({ field, typed, count }) => {
      const user = start();
      await save(user, 'Save acme', BUSY);
      await openDrawer(user);
      await reads(0, [], []);

      answers.push(CLEAN);
      await click(user, 'Advanced Settings');
      await user.type(screen.getByLabelText(field), typed);
      await click(user, 'Save');

      expect(
        await screen.findByText('Organisation updated successfully'),
      ).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await reads(count, count ? ['did not follow'] : [], []);
    },
  );
});

const Reads = ({ read }: { read: (name: string) => null }) => {
  useQuery({
    queryKey: QUERY_KEYS.orgs.default(),
    queryFn: () => read('organisations'),
  });
  useQuery({
    queryKey: QUERY_KEYS.system.organisation(),
    queryFn: () => read('yours'),
  });
  useQuery({
    queryKey: QUERY_KEYS.ingest.listeners(),
    queryFn: () => read('listeners'),
  });
  return null;
};

describe('the reads behind an organisation write', () => {
  const ALL = ['organisations', 'yours', 'listeners'];

  it.each([
    { write: 'update', element: <Update />, status: 200, reread: ALL },
    { write: 'update', element: <Update />, status: 503, reread: ALL },
    {
      write: 'delete',
      element: <Remove />,
      status: 500,
      reread: ['organisations', 'listeners'],
    },
  ])(
    'are read again after a $write answered $status',
    async ({ element, status, reread }) => {
      const answer = () =>
        HttpResponse.json(
          status < 300 ? ACME : { status, detail: 'The groups are left' },
          { status },
        );
      server.use(
        http.put('/api/v1/orgs/acme', answer),
        http.delete('/api/v1/orgs/acme', answer),
      );
      const read = vi.fn((_name: string) => null);
      render(
        <>
          <Reads read={read} />
          {element}
        </>,
        { wrapper },
      );
      const count = (name: string) =>
        read.mock.calls.filter(([called]) => called === name).length;
      await waitFor(() => expect(read).toHaveBeenCalledTimes(3));

      await userEvent.click(screen.getByRole('button', { name: 'Write' }));

      await waitFor(() =>
        expect(reread.map(count)).toEqual(reread.map(() => 2)),
      );
      if (element.type !== Remove) return;
      expect(
        await screen.findByText('Deleting organisation acme did not finish'),
      ).toBeInTheDocument();
      expect(screen.getByText('The groups are left')).toBeInTheDocument();
    },
  );
});

/** A response held until it is released. */
const gate = () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { held, release };
};

describe('an organisation write in flight', () => {
  it.each(screens.filter(({ write }) => write !== 'enable'))(
    'keeps the $write dialog and its fields as they are',
    async ({ element, submit }) => {
      const { held, release } = gate();
      const answer = async () => {
        await held;
        return HttpResponse.json(ACME);
      };
      server.use(
        API_CONFIG_MOCKS.auth.reauth.post.success(),
        http.get('/api/v1/auth/accounts', () =>
          HttpResponse.json({
            items: [],
            total_size: 0,
            next_page_token: null,
          }),
        ),
        http.post('/api/v1/orgs', answer),
        http.put('/api/v1/orgs/acme', answer),
        http.delete('/api/v1/orgs/acme', async () => {
          await held;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const user = userEvent.setup();
      render(element, { wrapper });

      await submit(user);
      await waitFor(() =>
        expect(
          document.querySelector('[role="dialog"] .ant-btn-loading'),
        ).not.toBeNull(),
      );
      await user.keyboard('{Escape}');

      const dialog = within(screen.getByRole('dialog'));
      const close = dialog.queryByRole('button', { name: 'Close' });
      if (close) expect(close).toBeDisabled();
      dialog
        .queryAllByRole('textbox')
        .forEach((field) => expect(field).toBeDisabled());
      release();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    },
  );

  it.each(
    screens.filter(({ write }) =>
      ['delete', 'disable', 'enable'].includes(write),
    ),
  )(
    'sends no $write when cancelled during the password check',
    async ({ element, submit }) => {
      const { held, release } = gate();
      const writes: string[] = [];
      let answered = false;
      server.use(
        http.get('/api/v1/auth/accounts', () =>
          HttpResponse.json({
            items: [],
            total_size: 0,
            next_page_token: null,
          }),
        ),
        http.post('/api/v1/auth/reauth', async () => {
          await held;
          answered = true;
          return HttpResponse.json({ grant: 'reauth-grant' });
        }),
        http.all('/api/v1/orgs/acme', ({ request }) => {
          writes.push(request.method);
          return HttpResponse.json(ACME);
        }),
      );
      const user = userEvent.setup();
      render(element, { wrapper });

      await submit(user);
      await click(user, 'Cancel');
      release();
      await waitFor(() => expect(answered).toBe(true));
      // The answer reaches the client a turn after the handler returns it.
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(writes).toEqual([]);
    },
  );
});
