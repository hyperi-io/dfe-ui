import { ApiError } from '@/core/config/api/client';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  expectNameRule,
  NAME_RULE_TEST_TIMEOUT_MS,
} from '@/core/utils/test-utils/expectNameRule';
import { ORG_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
import { server } from './CreateUpdateOrganisationForm.mocks';
import { CreateUpdateOrganisationForm, withLinkedTag } from './index';

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
global.IntersectionObserver = MockIntersectionObserver as any;

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('CreateUpdateOrganisationForm', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  test('renders core fields and submits on create without confirm merge gate', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();

    render(
      <CreateUpdateOrganisationForm
        initialValues={{
          name: '',
          display_name: '',
          org_ids: [],
        }}
        onFinish={onFinish}
        buttonLabel="Create"
      />,
      { wrapper },
    );

    await user.type(screen.getByPlaceholderText('Enter name'), 'NewOrg');
    await user.type(
      screen.getByPlaceholderText('Enter display name'),
      'New Org',
    );
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(onFinish).toHaveBeenCalledTimes(1);
    });
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'neworg',
        display_name: 'New Org',
      }),
    );
  });

  test(
    'takes the names the engine takes and refuses the ones it refuses',
    { timeout: NAME_RULE_TEST_TIMEOUT_MS },
    async () => {
      render(
        <CreateUpdateOrganisationForm
          initialValues={{ name: '', display_name: '', org_ids: [] }}
          onFinish={vi.fn()}
          buttonLabel="Create"
        />,
        { wrapper },
      );

      await expectNameRule({
        input: screen.getByPlaceholderText('Enter name'),
        message: ORG_NAME_VALIDATOR.message('Name'),
        accepts: ['acme-corp.eu', 'a'.repeat(64)],
        refuses: ['-acme', 'acme corp', 'a'.repeat(65)],
      });
    },
  );
});

describe('withLinkedTag', () => {
  test.each([
    { ids: [], previous: '', next: 'a', expected: ['a'] },
    { ids: ['a'], previous: 'a', next: 'ac', expected: ['ac'] },
    { ids: ['x', 'ac'], previous: 'ac', next: 'acme', expected: ['acme', 'x'] },
    { ids: ['acme', 'x'], previous: 'acme', next: '', expected: ['x'] },
    {
      ids: ['acme', 'x'],
      previous: 'acm',
      next: 'acme',
      expected: ['acme', 'x'],
    },
  ])('$previous -> $next over $ids', ({ ids, previous, next, expected }) => {
    expect(withLinkedTag(ids, previous, next)).toEqual(expected);
  });
});

describe('CreateUpdateOrganisationForm organisation IDs', () => {
  const orgIdTags = () =>
    Array.from(
      document.querySelectorAll('.ant-select-selection-item-content'),
    ).map((tag) => tag.textContent);

  const renderCreate = (onFinish = vi.fn()) =>
    render(
      <CreateUpdateOrganisationForm
        initialValues={{ name: '', display_name: '', org_ids: [] }}
        onFinish={onFinish}
        buttonLabel="Create"
      />,
      { wrapper },
    );

  test('keeps the IDs under Advanced Settings until opened', async () => {
    const user = userEvent.setup();
    renderCreate();
    const item = screen
      .getByText('Organisation IDs')
      .closest<HTMLElement>('.ant-form-item');

    expect(item).toHaveClass('ant-form-item-hidden');
    await user.click(screen.getByRole('button', { name: 'Advanced Settings' }));
    expect(item).not.toHaveClass('ant-form-item-hidden');
  });

  test('sends the name as the first ID while it is linked', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    renderCreate(onFinish);

    await user.type(screen.getByPlaceholderText('Enter name'), 'Acme');
    await user.type(screen.getByPlaceholderText('Enter display name'), 'Acme');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'acme', org_ids: ['acme'] }),
    );
  });

  test('adds a typed ID on Enter and saves on Enter with none typed', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    renderCreate(onFinish);

    await user.type(screen.getByPlaceholderText('Enter name'), 'acme');
    await user.type(screen.getByPlaceholderText('Enter display name'), 'Acme');
    await user.click(screen.getByRole('button', { name: 'Advanced Settings' }));
    const ids = screen.getByRole('combobox');
    await user.type(ids, 'acme-eu{Enter}');

    expect(orgIdTags()).toEqual(['acme', 'acme-eu']);
    expect(onFinish).not.toHaveBeenCalled();

    await user.type(ids, '{Enter}');

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({ org_ids: ['acme', 'acme-eu'] }),
    );
  });

  test('stops following the name once its ID is removed', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    renderCreate(onFinish);
    const name = screen.getByPlaceholderText('Enter name');

    await user.type(name, 'acme');
    await user.click(screen.getByRole('button', { name: 'Advanced Settings' }));
    expect(orgIdTags()).toEqual(['acme']);
    const remove = document.querySelector<HTMLElement>(
      '.ant-select-selection-item-remove',
    );
    if (!remove) throw new Error('no remove control on the linked ID');
    await user.click(remove);
    await user.type(name, '-corp');

    expect(orgIdTags()).toEqual([]);
  });

  test('refuses unassigned as a name', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    renderCreate(onFinish);

    await user.type(screen.getByPlaceholderText('Enter name'), 'unassigned');
    await user.type(screen.getByPlaceholderText('Enter display name'), 'U');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(
      await screen.findAllByText(/no organisation may use it/),
    ).not.toHaveLength(0);
    expect(onFinish).not.toHaveBeenCalled();
  });

  test.each([
    {
      field: 'display name',
      display: '   ',
      id: '',
      refusal: /Display name is required/,
    },
    {
      field: 'organisation ID',
      display: 'Acme',
      id: 'a'.repeat(129),
      refusal: /128 characters or fewer/,
    },
  ])(
    'refuses a $field the engine would not keep',
    async ({ display, id, refusal }) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      renderCreate(onFinish);

      await user.type(screen.getByPlaceholderText('Enter name'), 'acme');
      await user.type(
        screen.getByPlaceholderText('Enter display name'),
        display,
      );
      if (id) {
        await user.click(
          screen.getByRole('button', { name: 'Advanced Settings' }),
        );
        await user.click(screen.getByRole('combobox'));
        await user.paste(id);
        await user.keyboard('{Enter}');
      }
      await user.click(screen.getByRole('button', { name: 'Create' }));

      expect(await screen.findAllByText(refusal)).not.toHaveLength(0);
      expect(onFinish).not.toHaveBeenCalled();
    },
  );

  test('links nothing while the name is locked', async () => {
    const user = userEvent.setup();
    render(
      <CreateUpdateOrganisationForm
        initialValues={{
          name: 'acme',
          display_name: 'Acme',
          org_ids: ['acme-1'],
        }}
        onFinish={vi.fn()}
        disabledFields={{ name: true }}
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('button', { name: 'Advanced Settings' }));

    expect(orgIdTags()).toEqual(['acme-1']);
  });
});

describe('CreateUpdateOrganisationForm refusals', () => {
  const heldRefusal = (
    held: {
      hunt: string;
      org: string;
      tenant_ids: string[];
      branch: unknown;
    }[],
  ) =>
    new ApiError(409, 'Conflict', {
      title: 'Error',
      code: 'tenant_id_held',
      detail:
        "Org 'newco' cannot take a tenant id a hunt still reads for another org: hunt 'windows' reads acme-1 for org 'oldco' on main. Merge or close that review, or edit the hunt, first",
      held,
    });

  const renderForm = (error: Error, orgIds: string[] = ['acme-1']) =>
    render(
      <CreateUpdateOrganisationForm
        initialValues={{
          name: 'newco',
          display_name: 'New Co',
          org_ids: orgIds,
        }}
        onFinish={vi.fn()}
        error={error}
      />,
      { wrapper },
    );

  const orgIdsField = () => {
    const item = screen
      .getByText('Organisation IDs')
      .closest<HTMLElement>('.ant-form-item');
    if (!item) throw new Error('no Organisation IDs form item');
    return item;
  };

  test('names each hunt still reading the IDs, linked to it', async () => {
    renderForm(
      heldRefusal([
        { hunt: 'windows', org: 'oldco', tenant_ids: ['acme-1'], branch: null },
      ]),
    );

    expect(
      await screen.findByText(
        'Hunts still read these organisation IDs for another organisation',
      ),
    ).toBeInTheDocument();
    const hunt = screen.getByRole('link', { name: 'windows' });
    expect(hunt).toHaveAttribute('href', '/hunts?name=windows');
    expect(hunt.closest('li')).toHaveTextContent(
      'windows reads acme-1 for oldco',
    );
    expect(
      screen.getByText(
        'Use other organisation IDs, or edit those hunts first.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/cannot take a tenant id/),
    ).not.toBeInTheDocument();
  });

  const listed = <T,>(items: T[]) => ({
    items,
    total_size: items.length,
    next_page_token: null,
  });
  const windowsHunt = {
    name: 'windows',
    display_name: 'Windows logons',
    source_table: 's',
    target_table: 't',
    customer: '',
    cron: '',
    rules: [],
    running: false,
    too_aggressive: false,
    run_requested: false,
    enabled: true,
    auto_disabled_at: null,
    auto_disabled_reason: '',
    error: '',
  };
  const oldOrg = {
    name: 'oldco',
    display_name: 'Old Co',
    org_ids: ['acme-1'],
    enabled: true,
    created_at: '',
    updated_at: '',
  };

  test.each([
    {
      name: 'by display name once both are listed',
      handlers: [
        API_CONFIG_MOCKS.hunts.default.get.success({
          mockedResponse: listed([windowsHunt]),
        }),
        API_CONFIG_MOCKS.orgs.default.get.success({
          mockedResponse: listed([oldOrg]),
        }),
      ],
      link: 'Windows logons',
      line: 'Windows logons reads acme-1 for Old Co',
    },
    {
      name: 'by the stored names when neither is listed',
      handlers: [
        API_CONFIG_MOCKS.hunts.default.get.success({
          mockedResponse: listed([]),
        }),
        API_CONFIG_MOCKS.orgs.default.get.success({
          mockedResponse: listed([]),
        }),
      ],
      link: 'windows',
      line: 'windows reads acme-1 for oldco',
    },
    {
      name: 'by the stored names when the lists are refused',
      handlers: [
        API_CONFIG_MOCKS.hunts.default.get.error({ status: 403 }),
        API_CONFIG_MOCKS.orgs.default.get.error({ status: 403 }),
      ],
      link: 'windows',
      line: 'windows reads acme-1 for oldco',
    },
    {
      name: 'by the stored name for a listed hunt with no display name',
      handlers: [
        API_CONFIG_MOCKS.hunts.default.get.success({
          mockedResponse: listed([{ ...windowsHunt, display_name: '' }]),
        }),
        API_CONFIG_MOCKS.orgs.default.get.success({
          mockedResponse: listed([oldOrg]),
        }),
      ],
      link: 'windows',
      line: 'windows reads acme-1 for Old Co',
    },
  ])(
    'names the hunt and organisation $name',
    async ({ handlers, link, line }) => {
      server.use(...handlers);
      renderForm(
        heldRefusal([
          {
            hunt: 'windows',
            org: 'oldco',
            tenant_ids: ['acme-1'],
            branch: null,
          },
        ]),
      );

      const hunt = await screen.findByRole('link', { name: link });
      expect(hunt).toHaveAttribute('href', '/hunts?name=windows');
      await waitFor(() => expect(hunt.closest('li')).toHaveTextContent(line));
    },
  );

  test('announces the refusal to a screen reader', async () => {
    renderForm(
      heldRefusal([
        { hunt: 'windows', org: 'oldco', tenant_ids: ['acme-1'], branch: null },
      ]),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Hunts still read these organisation IDs for another organisation',
    );
  });

  test('says when the IDs come from a review not yet merged', async () => {
    renderForm(
      heldRefusal([
        {
          hunt: 'dns',
          org: 'oldco',
          tenant_ids: ['acme-1', 'acme-2'],
          branch: 'review/org-oldco',
        },
      ]),
      ['acme-1', 'acme-2'],
    );

    const hunt = await screen.findByRole('link', { name: 'dns' });
    expect(hunt.closest('li')).toHaveTextContent(
      'dns reads acme-1, acme-2 for oldco once review branch review/org-oldco merges',
    );
    expect(
      screen.getByText(
        'Use other organisation IDs, or merge or close the review first.',
      ),
    ).toBeInTheDocument();
  });

  test('shows a refused organisation ID on its field in the console words', async () => {
    renderForm(
      new ApiError(422, 'Unprocessable Entity', {
        title: 'Error',
        code: 'validation_error',
        detail: '1 validation error(s)',
        errors: [
          {
            field: 'org_ids.1',
            detail: "String should match pattern '^[^\\s,]+$'",
            code: 'string_pattern_mismatch',
          },
        ],
      }),
      ['acme-1', 'bad\tid'],
    );

    expect(
      await within(orgIdsField()).findByText(
        'Organisation ID "bad\\tid" may not be blank, hold a comma or a control character such as a tab, or start or end with a space',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('1 validation error(s)')).not.toBeInTheDocument();
    expect(screen.queryByText(/String should match/)).not.toBeInTheDocument();
  });

  test('keeps a refusal of any other field below the form', async () => {
    renderForm(
      new ApiError(422, 'Unprocessable Entity', {
        title: 'Error',
        code: 'validation_error',
        detail: '1 validation error(s)',
        errors: [{ field: 'display_name', detail: 'Field required' }],
      }),
    );

    expect(
      await screen.findByText('display_name: Field required'),
    ).toBeInTheDocument();
  });
});
