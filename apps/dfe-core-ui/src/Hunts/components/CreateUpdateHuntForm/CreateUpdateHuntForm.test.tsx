import {
  ADMIN_MOCKED_RESPONSE,
  server,
} from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { ApiError } from '@/core/config/api/client';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  expectNameRule,
  NAME_RULE_TEST_TIMEOUT_MS,
} from '@/core/utils/test-utils/expectNameRule';
import { RULE_HUNT_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { UpdateHuntDrawer } from '@/Hunts/components/UpdateHuntDrawer';
import { CreateUpdateHuntForm, UNKNOWN_ORG_CODE } from '.';

// The pickers read organisations, sources and rules, and the name rule needs none of them.
vi.mock('@/core/components/OrganisationSelect', () => ({
  OrganisationSelect: () => null,
}));
// Its editor needs a browser, and no case here opens it.
vi.mock('@/core/components/CreateCustomRuleDrawer', () => ({
  CreateCustomRuleDrawer: () => <button type="button">Add Custom Rule</button>,
}));
vi.mock('@/core/components/SourceSelect', () => ({
  SourceSelect: () => null,
}));
// The real picker reads the API, so it renders only for the cases about it.
const rulePicker = vi.hoisted(() => ({ real: false }));
vi.mock('@/Hunts/components/RuleSelectCreate', async (importOriginal) => {
  const { RuleSelect } =
    await importOriginal<
      typeof import('@/Hunts/components/RuleSelectCreate')
    >();
  return {
    RuleSelect: (props: ComponentProps<typeof RuleSelect>) =>
      rulePicker.real ? <RuleSelect {...props} /> : null,
  };
});
vi.mock('@/Hunts/components/CRONBuilderDrawer', () => ({
  CRONBuilderDrawer: ({ value }: { value?: string }) => (
    <input readOnly aria-label="Cron expression" value={value ?? ''} />
  ),
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

// Only the edit drawer's cases reach the API.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('CreateUpdateHuntForm name', () => {
  test(
    'takes the names the engine takes and refuses the ones it refuses',
    { timeout: NAME_RULE_TEST_TIMEOUT_MS },
    async () => {
      render(
        <CreateUpdateHuntForm
          onFinish={vi.fn()}
          isPending={false}
          error={null}
        />,
        { wrapper },
      );

      await expectNameRule({
        input: screen.getByLabelText(/^Name/),
        message: RULE_HUNT_NAME_VALIDATOR.message('Name'),
        accepts: ['Windows-Audit_1', '-leading', 'a'.repeat(128)],
        refuses: ['windows.audit', '.leading', 'a'.repeat(129)],
      });
    },
  );

  test('saves a hunt whose locked name the create endpoint would refuse', async () => {
    const onFinish = vi.fn();
    render(
      <CreateUpdateHuntForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        disabledFields={{ name: true }}
        initialValues={{
          name: 'imported.hunt',
          customers: ['acme'],
          rules: ['brute_force'],
          cron: ['*/15 * * * *'],
          log_buffer: 60,
          global_source_table_name: 'windows_audit',
          enabled: true,
        }}
      />,
      { wrapper },
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save Hunt' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByText(RULE_HUNT_NAME_VALIDATOR.message('Name')),
    ).not.toBeInTheDocument();
  });
});

describe('CreateUpdateHuntForm cron expressions', () => {
  const stored = {
    name: 'multi',
    customers: ['acme'],
    rules: ['brute_force'],
    cron: ['0 * * * *', '0 0 * * *'],
    log_buffer: 60,
    global_source_table_name: 'windows_audit',
    enabled: true,
  };
  const renderForm = (onFinish = vi.fn()) =>
    render(
      <CreateUpdateHuntForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        disabledFields={{ name: true }}
        initialValues={stored}
      />,
      { wrapper },
    );

  test('shows every stored expression', () => {
    renderForm();

    expect(
      screen
        .getAllByLabelText('Cron expression')
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['0 * * * *', '0 0 * * *']);
  });

  test('saves the list without an expression the user removed', async () => {
    const onFinish = vi.fn();
    renderForm(onFinish);

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove cron expression 1' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save Hunt' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(onFinish.mock.calls[0]?.[0].cron).toEqual(['0 0 * * *']);
  });

  test('keeps the last expression and refuses a new blank one', async () => {
    const onFinish = vi.fn();
    renderForm(onFinish);

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove cron expression 1' }),
    );
    expect(
      screen.getByRole('button', { name: 'Remove cron expression 1' }),
    ).toBeDisabled();

    await userEvent.click(
      screen.getByRole('button', { name: 'Add cron expression' }),
    );
    expect(screen.getAllByLabelText('Cron expression')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Save Hunt' }));

    expect(await screen.findByText('Cron is required')).toBeInTheDocument();
    expect(onFinish).not.toHaveBeenCalled();
  });
});

describe('CreateUpdateHuntForm enabled', () => {
  const stored = {
    name: 'windows_audit',
    customers: ['acme'],
    rules: ['brute_force'],
    cron: ['*/15 * * * *'],
    log_buffer: 60,
    global_source_table_name: 'windows_audit',
    enabled: true,
  };

  test.each([
    { case: 'left on', clicks: 0, saved: true },
    { case: 'turned off', clicks: 1, saved: false },
    { case: 'turned off then on', clicks: 2, saved: true },
  ])(
    'saves enabled as the switch holds it, $case',
    async ({ clicks, saved }) => {
      const onFinish = vi.fn();
      render(
        <CreateUpdateHuntForm
          onFinish={onFinish}
          isPending={false}
          error={null}
          disabledFields={{ name: true }}
          initialValues={stored}
        />,
        { wrapper },
      );
      const toggle = screen.getByRole('switch', { name: 'Enabled' });
      expect(toggle).toBeChecked();

      for (let i = 0; i < clicks; i++) {
        await userEvent.click(toggle);
      }
      await userEvent.click(screen.getByRole('button', { name: 'Save Hunt' }));

      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
      expect(onFinish.mock.calls[0]?.[0].enabled).toBe(saved);
    },
  );
});

describe('CreateUpdateHuntForm refusals', () => {
  const organisationsField = () => {
    const item = screen
      .getByText('Organisations')
      .closest<HTMLElement>('.ant-form-item');
    if (!item) throw new Error('no Organisations form item');
    return item;
  };

  test('shows an unregistered organisation under the organisations it names', async () => {
    const refusal = "Not a registered org: 'gone-co'";
    render(
      <CreateUpdateHuntForm
        onFinish={vi.fn()}
        isPending={false}
        error={
          new ApiError(422, 'Unprocessable Entity', {
            title: 'Error',
            code: UNKNOWN_ORG_CODE,
            detail: refusal,
          })
        }
      />,
      { wrapper },
    );

    expect(
      await within(organisationsField()).findByText(refusal),
    ).toBeInTheDocument();
    expect(screen.getAllByText(refusal)).toHaveLength(1);
  });

  test('keeps any other refusal below the form', async () => {
    render(
      <CreateUpdateHuntForm
        onFinish={vi.fn()}
        isPending={false}
        error={
          new ApiError(409, 'Conflict', {
            title: 'Error',
            code: 'conflict',
            detail: "Hunt 'brute_force' already exists",
          })
        }
      />,
      { wrapper },
    );

    expect(
      await screen.findByText("Hunt 'brute_force' already exists"),
    ).toBeInTheDocument();
    expect(
      within(organisationsField()).queryByText(/already exists/),
    ).not.toBeInTheDocument();
  });
});

describe('CreateUpdateHuntForm runner stop', () => {
  const stored = {
    name: 'stopped',
    customers: ['acme'],
    rules: ['brute_force'],
    cron: ['0 * * * *'],
    log_buffer: 60,
    global_source_table_name: 'windows_audit',
    enabled: true,
  };
  const renderForm = ({
    autoDisabled,
    onFinish = vi.fn(),
  }: {
    autoDisabled?: { at: number; reason: string } | null;
    onFinish?: () => void;
  }) =>
    render(
      <CreateUpdateHuntForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        disabledFields={{ name: true }}
        initialValues={stored}
        autoDisabled={autoDisabled}
      />,
      { wrapper },
    );

  test.each([
    {
      case: 'with a reason',
      reason: 'resource_limit:241',
      copy: /^Auto-disabled by the hunt runner on .+ after hitting ClickHouse's memory limit repeatedly\.$/,
    },
    {
      case: 'without a reason',
      reason: '',
      copy: /^Auto-disabled by the hunt runner on .+ after hitting a ClickHouse resource limit repeatedly\.$/,
    },
  ])(
    'says when and why the hunt runner auto-disabled the hunt $case',
    ({ reason, copy }) => {
      renderForm({ autoDisabled: { at: 1_763_300_000, reason } });

      expect(screen.getByText(copy)).toBeInTheDocument();
      expect(screen.queryByText(/resource_limit/)).toBeNull();
      expect(
        screen.getByText('Turn Enabled on and save to start it again.'),
      ).toBeInTheDocument();
    },
  );

  // The alert says it all, so the switch keeps its one line in both states.
  test.each([
    {
      case: 'auto-disabled by the hunt runner',
      autoDisabled: { at: 1_763_300_000, reason: 'resource_limit:241' },
    },
    { case: 'not auto-disabled', autoDisabled: null },
  ])(
    'describes the Enabled switch once for a hunt $case',
    ({ autoDisabled }) => {
      renderForm({ autoDisabled });

      expect(
        screen.getAllByText(
          'A disabled hunt keeps its configuration and fires nothing.',
        ),
      ).toHaveLength(1);
    },
  );

  test.each([
    { case: 'is not passed', autoDisabled: undefined },
    { case: 'is null', autoDisabled: null },
  ])('shows no stop notice when autoDisabled $case', ({ autoDisabled }) => {
    renderForm({ autoDisabled });

    expect(screen.queryByText(/Auto-disabled by the hunt runner/)).toBeNull();
  });

  test('turning the Enabled switch on submits enabled: true', async () => {
    const onFinish = vi.fn();
    render(
      <CreateUpdateHuntForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        disabledFields={{ name: true }}
        initialValues={{ ...stored, enabled: false }}
        autoDisabled={{ at: 1_763_300_000, reason: 'resource_limit:241' }}
      />,
      { wrapper },
    );
    const toggle = screen.getByRole('switch', { name: 'Enabled' });

    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('button', { name: 'Save Hunt' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(onFinish.mock.calls[0]?.[0].enabled).toBe(true);
  });
});

describe('UpdateHuntDrawer save', () => {
  const opened = {
    name: 'windows_audit',
    display_name: 'Windows audit',
    cron: '*/5 * * * *',
    log_buffer: 120,
    global_source_table_name: 'windows_audit',
    customers: ['acme'],
    rules: [{ rule_name: 'brute_force', fault: '' }],
    enabled: true,
    auto_disabled_reason: '',
    error: '',
  };
  const stopped = { ...opened, auto_disabled_at: 1_763_300_000 };

  /** Opens the drawer, lets the hunt move to *latest*, then saves. */
  const save = async (latest: typeof opened) => {
    const puts: Record<string, unknown>[] = [];
    server.use(
      http.get('/api/v1/hunts/windows_audit', () => HttpResponse.json(latest)),
      http.put('/api/v1/hunts/windows_audit', async ({ request }) => {
        puts.push((await request.json()) as Record<string, unknown>);
        await delay('infinite');
        return HttpResponse.json(latest);
      }),
    );
    const { rerender } = render(<UpdateHuntDrawer hunt={opened} />, {
      wrapper,
    });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Edit Hunt' }),
    );
    await userEvent.type(await screen.findByLabelText(/^Display Name/), ' v2');
    rerender(<UpdateHuntDrawer hunt={latest} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save Hunt' }));
    return puts;
  };

  test('leaves a stop the runner recorded meanwhile, and locks the drawer', async () => {
    const puts = await save(stopped);

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({
      display_name: 'Windows audit v2',
      log_buffer: 120,
    });
    expect(puts[0]).not.toHaveProperty('enabled');
    expect(screen.getByLabelText(/^Display Name/)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
  });

  test('shows the chosen rules by their titles, also during a search', async () => {
    rulePicker.real = true;
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] }),
      ),
      http.get('/api/v1/rules', () =>
        HttpResponse.json({ items: [], total_size: 0 }),
      ),
    );
    const titled = { ...opened.rules[0]!, display_name: 'Brute force' };
    render(<UpdateHuntDrawer hunt={{ ...opened, rules: [titled] }} />, {
      wrapper,
    });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Edit Hunt' }),
    );

    await screen.findAllByTitle('Brute force');
    await userEvent.type(screen.getByRole('combobox', { name: /Rules/ }), 'zz');

    expect(screen.getByTitle('Brute force')).toBeInTheDocument();
    rulePicker.real = false;
  });

  test('writes nothing over a hunt changed since it was opened', async () => {
    const puts = await save({ ...opened, cron: '0 3 * * *' });

    expect(
      await screen.findByText(/changed since you opened it/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Display Name/)).toHaveValue(
      'Windows audit v2',
    );
    expect(puts).toHaveLength(0);
  });
});

describe('a hunt the rule feeds write', () => {
  const show = (generated: boolean) =>
    render(
      <CreateUpdateHuntForm
        onFinish={vi.fn()}
        isPending={false}
        error={null}
        generated={generated}
      />,
      { wrapper },
    );
  afterEach(() => {
    rulePicker.real = false;
  });

  test.each([
    { writer: 'a person', generated: false, offered: 1 },
    { writer: 'the rule feeds', generated: true, offered: 0 },
  ])(
    'offers a custom rule only where $writer writes the hunt',
    async ({ generated, offered }) => {
      rulePicker.real = true;
      server.use(
        http.get('/api/v1/auth/me', () =>
          HttpResponse.json({ ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] }),
        ),
        http.get('/api/v1/rules', () =>
          HttpResponse.json({ items: [], total_size: 0 }),
        ),
      );
      show(generated);

      await screen.findByRole('combobox');

      expect(
        screen.queryAllByRole('button', { name: 'Add Custom Rule' }),
      ).toHaveLength(offered);
    },
  );

  test.each([
    { writer: 'a person', generated: false, links: [] },
    { writer: 'the rule feeds', generated: true, links: ['/rule-feeds'] },
  ])(
    'says where to change it only where $writer writes the hunt',
    ({ generated, links }) => {
      show(generated);

      expect(
        screen
          .queryAllByRole('link', { name: 'Rule feeds' })
          .map((link) => link.getAttribute('href')),
      ).toEqual(links);
      expect(
        screen.queryAllByText(/The rule feeds write this hunt\./),
      ).toHaveLength(links.length);
    },
  );
});

describe('the hunt rule picker', () => {
  const rule = (name: string) => ({ name, display_name: `Rule ${name}` });

  test('asks the engine for a rule beyond the first page', async () => {
    const { RuleSelect } = await vi.importActual<
      typeof import('@/Hunts/components/RuleSelectCreate')
    >('@/Hunts/components/RuleSelectCreate');
    const onChange = vi.fn();
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] }),
      ),
      http.get('/api/v1/rules', ({ request }) => {
        const search = new URL(request.url).searchParams.get('search');
        const items = [rule(search ? 'r51' : 'r1')];
        return HttpResponse.json({ items, total_size: 51 });
      }),
    );
    render(
      <RuleSelect
        mode="multiple"
        showCreate={false}
        value={['r1']}
        onChange={onChange}
      />,
      { wrapper },
    );
    const picker = await screen.findByRole('combobox');

    await userEvent.click(picker);
    // Its tag and its row in the list.
    expect(await screen.findAllByTitle('Rule r1')).toHaveLength(2);
    await userEvent.type(picker, 'r51');
    await screen.findByTitle('Rule r51');
    // The picked rule matches nothing typed, and keeps its name on its tag.
    expect(screen.getAllByTitle('Rule r1')).toHaveLength(1);
    expect(screen.queryByTitle('r1')).toBeNull();
    fireEvent.keyDown(picker, { key: 'Enter', keyCode: 13 });

    expect(onChange).toHaveBeenCalledWith(['r1', 'r51']);
  });

  test('takes no rule on Enter before the search answers', async () => {
    const { RuleSelect } = await vi.importActual<
      typeof import('@/Hunts/components/RuleSelectCreate')
    >('@/Hunts/components/RuleSelectCreate');
    const onChange = vi.fn();
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] }),
      ),
      http.get('/api/v1/rules', () =>
        HttpResponse.json({ items: [rule('r1')], total_size: 1 }),
      ),
    );
    render(
      <RuleSelect
        mode="multiple"
        showCreate={false}
        value={[]}
        onChange={onChange}
      />,
      { wrapper },
    );
    const picker = await screen.findByRole('combobox');
    await userEvent.click(picker);
    await screen.findByTitle('Rule r1');

    await userEvent.type(picker, 'r51');
    // Keys go by `keyCode`, which user-event leaves unset.
    fireEvent.keyDown(picker, { key: 'Enter', keyCode: 13 });

    expect(onChange).not.toHaveBeenCalled();
  });

  test('shows why the rules could not be read', async () => {
    const { RuleSelect } = await vi.importActual<
      typeof import('@/Hunts/components/RuleSelectCreate')
    >('@/Hunts/components/RuleSelectCreate');
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] }),
      ),
      http.get('/api/v1/rules', () =>
        HttpResponse.json(
          { title: 'Unavailable', detail: 'no rule store' },
          { status: 503 },
        ),
      ),
    );
    render(<RuleSelect mode="multiple" showCreate={false} />, { wrapper });

    expect(
      await screen.findByText('no rule store', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});
