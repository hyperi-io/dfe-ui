import { AccountGroupSelect } from '@/core/components/AccountGroupSelect';
import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { expectNoEarlierRows } from '@/core/utils/test-utils/expectNoEarlierRows';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { OrganisationSelect } from '.';

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

it.each([
  { by: 'display name', typed: 'Acme' },
  { by: 'name', typed: 'org-17' },
])('lists an organisation the engine matched by $by', async ({ typed }) => {
  server.use(
    http.get('/api/v1/orgs', () =>
      HttpResponse.json({
        items: [{ name: 'org-17', display_name: 'Acme Pty Ltd' }],
        next_page_token: null,
      }),
    ),
  );
  const user = userEvent.setup();
  render(<OrganisationSelect />, { wrapper });

  await waitFor(() => expect(screen.getByRole('combobox')).toBeEnabled());
  await user.type(screen.getByRole('combobox'), typed);

  expect(await screen.findByTitle('Acme Pty Ltd')).toBeInTheDocument();
});

it.each([
  {
    select: 'organisation',
    Picker: OrganisationSelect,
    path: '/api/v1/orgs',
    row: (search: string | null) =>
      search
        ? { name: 'globex', display_name: 'Globex' }
        : { name: 'acme', display_name: 'Acme' },
    typed: 'Globex',
    shown: ['Acme', 'Globex'] as [string, string],
  },
  {
    select: 'group',
    Picker: AccountGroupSelect,
    path: '/api/v1/auth/groups',
    row: (search: string | null) => ({ name: search ? 'triage' : 'ops' }),
    typed: 'triage',
    shown: ['ops', 'triage'] as [string, string],
  },
])('offers no row of an earlier search in the $select select', (picker) =>
  expectNoEarlierRows({ ...picker, server, wrapper }),
);
