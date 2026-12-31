import { ApiError } from '@/core/config/api/client';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { transformSourceFormDataToRequestBody } from '@/Sources/utils/transformSourceData/transformSourceFormDataToRequestBody';
import { render, screen, waitFor, within } from '@testing-library/react';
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
import { CloneSourceDrawer } from '@/Sources/components/CloneSourceDrawer';
import { CreateUpdateSourceForm } from '.';
import { ownTableHandlers, server } from './CreateUpdateSourceForm.mocks';
import { CreateUpdateSourceFormData } from './sourceForm.schema';

// The field-maps provider behind the form reads the URL to keep filters
// shareable, and re-runs on the search params' identity, so these stay stable.
vi.mock('next/navigation', () => {
  const searchParams = new URLSearchParams();
  const router = { replace: vi.fn() };
  return {
    useRouter: () => router,
    useSearchParams: () => searchParams,
    usePathname: () => '/sources',
  };
});

// Ace needs a real browser; the fetcher config editor is off this form's path.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => null,
}));

// jsdom has no IntersectionObserver; the field-maps list pages on one.
class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const testWrapper = buildTestWrapper().withTheme().withReactQuery();
const { wrapper } = testWrapper;

describe('CreateUpdateSourceForm archive', () => {
  it('carries an archive decision through a fresh create', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
      />,
      { wrapper },
    );

    await user.type(
      await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 }),
      'crates-audit',
    );
    await user.type(screen.getByLabelText(/^Field/), '_json.app');
    await user.type(screen.getByLabelText(/^Value/), 'kv-proof');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    const submitted = onFinish.mock.calls[0][0] as CreateUpdateSourceFormData;
    expect(submitted.archive).toBe(false);
    // The drawer sends whatever this returns, so the field reaches the engine.
    expect(transformSourceFormDataToRequestBody(submitted).archive).toBe(false);
  });
});

const RECEIVER_SOURCE: CreateUpdateSourceFormData = {
  source: 'okta',
  enabled: true,
  archive: false,
  origin: 'receiver',
  match: { field: 'data_stream.dataset', operator: 'equals', value: 'x' },
  receiver_ui_config: { table: 'main' },
};

describe('CreateUpdateSourceForm expression', () => {
  it('shows a refused expression with the engine reason beside it and the span underlined', async () => {
    const refusal = new ApiError(422, 'Unprocessable Content', {
      title: 'Error',
      code: 'invalid_rule',
      detail: 'The receiver would refuse this rule',
      errors: [{ field: 'when', detail: "unknown function 'lower'" }],
      source: 'okta',
      rule_errors: [
        {
          field: 'when',
          message: "unknown function 'lower'",
          span: { start: 0, end: 5 },
        },
      ],
    });
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={refusal}
        initialValues={{
          ...RECEIVER_SOURCE,
          when: "lower(data_stream.dataset) == 'okta.system'",
          receiver_ui_config: { table: 'main', match_mode: 'expression' },
        }}
      />,
      { wrapper },
    );

    const expression = await screen.findByLabelText(
      /^Expression/,
      {},
      { timeout: 15_000 },
    );
    await waitFor(() =>
      expect(expression).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(expression.closest('.ant-form-item')).toHaveTextContent(
      "unknown function 'lower'",
    );
    expect(screen.getByLabelText('Refused at: lower')).toHaveTextContent(
      'lower',
    );
    await waitFor(() => {
      expect((expression as HTMLTextAreaElement).selectionStart).toBe(0);
      expect((expression as HTMLTextAreaElement).selectionEnd).toBe(5);
    });
    expect(screen.queryByLabelText(/^Field/)).not.toBeInTheDocument();
    // The reason is shown once, at the expression, and the foot of the form points there.
    expect(
      screen.getByText(
        'The receiver would refuse this match. The reason is marked on it above.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("unknown function 'lower'", { exact: false }),
    ).toHaveLength(1);
  });

  it('sends the expression as when once the match is switched to it', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        initialValues={RECEIVER_SOURCE}
      />,
      { wrapper },
    );

    // A button-style radio takes the click on its label, not its hidden input.
    await user.click(
      await screen.findByText('CEL Fast expression', {}, { timeout: 15_000 }),
    );
    // One paste, not a keystroke each: every change re-validates the whole form.
    await user.click(screen.getByLabelText(/^Expression/));
    await user.paste("data_stream.dataset == 'okta.system'");
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    const body = transformSourceFormDataToRequestBody(
      onFinish.mock.calls[0][0] as CreateUpdateSourceFormData,
    );
    expect(body.when).toBe("data_stream.dataset == 'okta.system'");
    expect(body.match).toBeNull();
  });
});

describe('CreateUpdateSourceForm compatibility', () => {
  it('still refuses a blank condition while the alias fields are on the form and empty', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        initialValues={{
          ...RECEIVER_SOURCE,
          match: {
            field: 'data_stream.dataset',
            operator: 'equals',
            value: '',
          },
          compat_profiles: [{ profile: 'dfe-legacy-2x' }],
        }}
      />,
      { wrapper },
    );

    await screen.findByLabelText(
      'DFE 2.0 and 2.1 senders aliases',
      {},
      { timeout: 15_000 },
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Value is required', {}, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('binds the profiles chosen for this source and its aliases', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        initialValues={RECEIVER_SOURCE}
      />,
      { wrapper },
    );

    await user.click(
      await screen.findByRole(
        'radio',
        { name: 'Chosen for this source' },
        { timeout: 15_000 },
      ),
    );
    // An alias does nothing under a profile the source does not bind, so none is offered.
    expect(
      screen.queryByLabelText('DFE 2.0 and 2.1 senders aliases'),
    ).not.toBeInTheDocument();
    await user.click(
      await screen.findByRole('switch', {
        name: 'Bind DFE 2.0 and 2.1 senders',
      }),
    );
    await user.type(
      screen.getByLabelText('DFE 2.0 and 2.1 senders aliases'),
      'firewall{enter}',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    const body = transformSourceFormDataToRequestBody(
      onFinish.mock.calls[0][0] as CreateUpdateSourceFormData,
    );
    expect(body.compat_profiles).toStrictEqual([{ profile: 'dfe-legacy-2x' }]);
    expect(body.aliases).toStrictEqual({ 'dfe-legacy-2x': ['firewall'] });
  });

  it('shows an alias another source already claims on that alias field', async () => {
    const refusal = new ApiError(409, 'Conflict', {
      title: 'Error',
      code: 'alias_conflict',
      detail: "'firewall' already maps to cisco-asa under dfe-legacy-2x",
      source: 'okta',
      conflicting_source: 'cisco-asa',
      profile: 'dfe-legacy-2x',
      alias: 'firewall',
    });
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={refusal}
        initialValues={{
          ...RECEIVER_SOURCE,
          aliases: { 'dfe-legacy-2x': ['firewall'] },
        }}
      />,
      { wrapper },
    );

    const aliases = await screen.findByLabelText(
      'DFE 2.0 and 2.1 senders aliases',
      {},
      { timeout: 15_000 },
    );
    const item = aliases.closest('.ant-form-item');
    await waitFor(() =>
      expect(item).toHaveTextContent(
        "'firewall' already maps to cisco-asa under dfe-legacy-2x",
      ),
    );
  });
});

describe('CreateUpdateSourceForm views', () => {
  const storedViews = [
    {
      standard: 'sigma',
      taxonomy: 'windows',
      log_sources: [{ category: 'process_creation' }],
    },
    { standard: 'ecs', field_map: 'ecs/shared-probe' },
  ];

  it.each([
    { name: 'with views', views: storedViews, tab: true },
    { name: 'with no views', views: [], tab: false },
  ])(
    'a shared-table source $name shows the Views tab: $tab, and keeps its views',
    async ({ views, tab }) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      render(
        <CreateUpdateSourceForm
          onFinish={onFinish}
          isPending={false}
          error={null}
          buttonLabel="Update Source"
          initialValues={{
            source: 'shared-probe',
            enabled: true,
            archive: false,
            origin: 'receiver',
            match: {
              field: 'data_stream.dataset',
              operator: 'equals',
              value: 'probe.log',
            },
            receiver_ui_config: { table: 'main' },
            views,
          }}
        />,
        { wrapper },
      );

      await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
      expect(!!screen.queryByRole('tab', { name: 'Views' })).toBe(tab);
      // A shared-table source has no meta schema, so the Transform tab stays hidden.
      expect(
        screen.queryByRole('tab', { name: 'Transform' }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Update Source' }));

      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
        timeout: 10_000,
      });
      const submitted = onFinish.mock.calls[0][0] as CreateUpdateSourceFormData;
      // The engine's update replaces the version, so a body without views clears them.
      expect(transformSourceFormDataToRequestBody(submitted).views).toEqual(
        views,
      );
    },
  );
});

describe('CreateUpdateSourceForm meta schema', () => {
  it('stops a clone of an own-topic fetcher with no meta schema, and opens the tab that holds the error', async () => {
    server.use(...ownTableHandlers);
    const user = userEvent.setup();
    const onFinish = vi.fn();
    // What the clone drawer seeds from a source saved with no meta schema.
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        buttonLabel="Clone Source"
        initialValues={{
          source: 'legacyfetch-copy',
          enabled: true,
          archive: false,
          origin: 'fetcher',
          fetcher: { source_type: 'crates_io', topic: 'own', config: '' },
          schema: { meta_schema: '', meta_schema_version: '' },
        }}
      />,
      { wrapper },
    );

    const tableSettings = await screen.findByRole(
      'tab',
      { name: /Table Settings/ },
      { timeout: 15_000 },
    );
    expect(tableSettings).toHaveAttribute('aria-selected', 'false');
    await user.click(screen.getByRole('button', { name: 'Clone Source' }));

    expect(
      await screen.findByText(
        /validation errors in the following tabs: Table Settings/,
        {},
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Meta schema is required')).toBeInTheDocument();
    // The refused field is on a tab the user had not opened, so the form opens it.
    expect(screen.getByRole('tab', { name: /Table Settings/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('submits a clone of a shared-topic fetcher with no meta schema, and sends none', async () => {
    server.use(...ownTableHandlers);
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        buttonLabel="Clone Source"
        initialValues={{
          source: 'sharedfetch-copy',
          enabled: true,
          archive: false,
          origin: 'fetcher',
          fetcher: { source_type: 'crates_io', topic: 'main', config: '' },
          schema: { meta_schema: '', meta_schema_version: '' },
        }}
      />,
      { wrapper },
    );

    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    await user.click(screen.getByRole('button', { name: 'Clone Source' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    const submitted = onFinish.mock.calls[0][0] as CreateUpdateSourceFormData;
    expect(
      transformSourceFormDataToRequestBody(submitted).schema?.meta_schema,
    ).toBeUndefined();
  });

  it('stops a meta schema with no version on the Table Settings tab', async () => {
    server.use(...ownTableHandlers);
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        buttonLabel="Clone Source"
        initialValues={{
          source: 'legacyfetch-copy',
          enabled: true,
          archive: false,
          origin: 'fetcher',
          fetcher: { source_type: 'crates_io', topic: 'own', config: '' },
          schema: { meta_schema: 'meta/syslog', meta_schema_version: '' },
        }}
      />,
      { wrapper },
    );

    await screen.findByRole(
      'tab',
      { name: /Table Settings/ },
      { timeout: 15_000 },
    );
    await user.click(screen.getByRole('button', { name: 'Clone Source' }));

    expect(
      await screen.findByText(
        /validation errors in the following tabs: Table Settings/,
        {},
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Meta schema version is required'),
    ).toBeInTheDocument();
    expect(onFinish).not.toHaveBeenCalled();
  });
});

describe('CreateUpdateSourceForm transform', () => {
  it('sends a clear when No Transform replaces a stored transform', async () => {
    server.use(...ownTableHandlers);
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        buttonLabel="Update Source"
        initialValues={{
          source: 'own-probe',
          enabled: true,
          archive: false,
          origin: 'receiver',
          match: {
            field: 'data_stream.dataset',
            operator: 'equals',
            value: 'probe.log',
          },
          receiver_ui_config: { table: 'own' },
          header: { type: 'common-header/timeseries', version: '1.0.0' },
          schema: {
            meta_schema: 'meta/aws/cloudtrail',
            meta_schema_version: '1.0.0',
            engine: '',
          },
          transform: { engine: 'vrl' },
        }}
      />,
      { wrapper },
    );

    // A role query with a name works out the name of every tab, radio and
    // button in the form, and findByRole repeats that on every render while
    // it waits. The text and label queries find the same controls.
    const transformTab = (await screen.findByText('Transform')).closest(
      '[role="tab"]',
    );
    expect(transformTab).not.toBeNull();
    await user.click(transformTab as HTMLElement);
    await user.click(screen.getByLabelText('No Transform'));
    expect(
      screen.queryByLabelText(/^Transform Engine/),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update Source' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    const submitted = onFinish.mock.calls[0][0] as CreateUpdateSourceFormData;
    // The engine keeps a transform the body leaves out.
    expect(transformSourceFormDataToRequestBody(submitted)).toHaveProperty(
      'transform',
      null,
    );
  });
});

describe('CreateUpdateSourceForm reserved names', () => {
  const RESERVED_NAMES_URL = API_CONFIG_MOCKS.sources.reservedNames.mockedUrl;
  const CLIENT_WORDING = 'dlq is a core table name. Pick another name.';
  const ENGINE_REFUSAL =
    "source 'dlq' would write to the 'dlq' table, which the core schema owns. Pick another name.";

  /** Answers the reserved list as the engine does, and counts the reads. */
  const countReservedNameReads = (respond?: () => Response) => {
    const reads = { count: 0 };
    server.use(
      http.get(RESERVED_NAMES_URL, () => {
        reads.count += 1;
        return (
          respond?.() ??
          HttpResponse.json({
            items: ['alert_state', 'dlq', 'main'],
            total_size: 3,
            next_page_token: null,
          })
        );
      }),
    );
    return reads;
  };

  it.each(['dlq', 'main'])(
    'refuses %s beside the name field and does not save, after one read of the list',
    async (name) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      const reads = countReservedNameReads();
      render(
        <CreateUpdateSourceForm
          onFinish={onFinish}
          isPending={false}
          error={null}
        />,
        { wrapper },
      );

      const field = await screen.findByLabelText(
        /^Source Name/,
        {},
        { timeout: 15_000 },
      );
      await waitFor(() => expect(reads.count).toBe(1));
      await user.type(field, name);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(field.closest('.ant-form-item')).toHaveTextContent(
          `${name} is a core table name. Pick another name.`,
        ),
      );
      expect(onFinish).not.toHaveBeenCalled();
      expect(reads.count).toBe(1);
    },
  );

  it('saves a name that only contains a reserved one', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const reads = countReservedNameReads();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
      />,
      { wrapper },
    );

    const field = await screen.findByLabelText(
      /^Source Name/,
      {},
      { timeout: 15_000 },
    );
    await waitFor(() => expect(reads.count).toBe(1));
    await user.type(field, 'main-audit');
    await user.type(screen.getByLabelText(/^Field/), '_json.app');
    await user.type(screen.getByLabelText(/^Value/), 'kv-proof');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    expect(screen.queryByText(/is a core table name/)).not.toBeInTheDocument();
  });

  it('gives a name the engine could never take its format error alone', async () => {
    const user = userEvent.setup();
    const reads = countReservedNameReads();
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={null}
      />,
      { wrapper },
    );

    const field = await screen.findByLabelText(
      /^Source Name/,
      {},
      { timeout: 15_000 },
    );
    await waitFor(() => expect(reads.count).toBe(1));
    await user.type(field, 'alert_state');

    await waitFor(() =>
      expect(field.closest('.ant-form-item')).toHaveTextContent(
        'Source name must be lowercase letters, numbers and hyphens',
      ),
    );
    expect(screen.queryByText(/is a core table name/)).not.toBeInTheDocument();
  });

  const nameRefusal = () =>
    new ApiError(409, 'Conflict', {
      title: 'Error',
      code: 'conflict',
      detail: ENGINE_REFUSAL,
      source: 'dlq',
    });

  it('leaves the save to the engine when the list cannot be read', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    countReservedNameReads(
      () => new HttpResponse(null, { status: 403, statusText: 'Forbidden' }),
    );
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        initialValues={{ ...RECEIVER_SOURCE, source: 'dlq' }}
      />,
      { wrapper },
    );

    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
  });

  it("shows the 409 on the Source Name field in the check's words, once, and clears it on the next edit", async () => {
    const user = userEvent.setup();
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={nameRefusal()}
        initialValues={{ ...RECEIVER_SOURCE, source: 'dlq' }}
      />,
      { wrapper },
    );

    const field = await screen.findByLabelText(
      /^Source Name/,
      {},
      { timeout: 15_000 },
    );
    await waitFor(() =>
      expect(field.closest('.ant-form-item')).toHaveTextContent(CLIENT_WORDING),
    );
    expect(field).toHaveAttribute('aria-invalid', 'true');
    // The engine's sentence names the source three times, so the field carries the check's.
    expect(screen.queryByText(ENGINE_REFUSAL)).not.toBeInTheDocument();
    expect(screen.getAllByText(CLIENT_WORDING)).toHaveLength(1);

    await user.type(field, '2');
    await waitFor(() =>
      expect(screen.queryByText(CLIENT_WORDING)).not.toBeInTheDocument(),
    );
  });

  it('marks the Configuration tab and lists it in the banner for a 409 on the name, until the name is edited', async () => {
    const user = userEvent.setup();
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={nameRefusal()}
        initialValues={{ ...RECEIVER_SOURCE, source: 'dlq' }}
      />,
      { wrapper },
    );

    const field = await screen.findByLabelText(
      /^Source Name/,
      {},
      { timeout: 15_000 },
    );
    const tab = screen.getByRole('tab', { name: /Configuration/ });
    expect(
      await screen.findByText(
        /There are validation errors in the following tabs: Configuration/,
      ),
    ).toBeInTheDocument();
    expect(within(tab).getByRole('button')).toBeInTheDocument();

    await user.type(field, '2');
    await waitFor(() =>
      expect(
        screen.queryByText(/There are validation errors in the following tabs/),
      ).not.toBeInTheDocument(),
    );
    expect(within(tab).queryByRole('button')).not.toBeInTheDocument();
  });

  it('returns to the first tab to show the refusal', async () => {
    const user = userEvent.setup();
    server.use(...ownTableHandlers);
    const { rerender } = render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={null}
        initialValues={{
          ...RECEIVER_SOURCE,
          source: 'dlq',
          receiver_ui_config: { table: 'own' },
          schema: { meta_schema: 'meta/okta', meta_schema_version: '1.0.0' },
        }}
      />,
      { wrapper },
    );
    await user.click(
      await screen.findByRole(
        'tab',
        { name: 'Table Settings' },
        { timeout: 15_000 },
      ),
    );

    rerender(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={nameRefusal()}
        initialValues={{
          ...RECEIVER_SOURCE,
          source: 'dlq',
          receiver_ui_config: { table: 'own' },
          schema: { meta_schema: 'meta/okta', meta_schema_version: '1.0.0' },
        }}
      />,
    );

    expect(
      await screen.findByRole('tab', { name: /Configuration/, selected: true }),
    ).toBeInTheDocument();
  });

  it('keeps the engine refusal at the foot for a source whose name is fixed', async () => {
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={nameRefusal()}
        disabledFields={{ source: true }}
        initialValues={{ ...RECEIVER_SOURCE, source: 'dlq' }}
      />,
      { wrapper },
    );

    const field = await screen.findByLabelText(
      /^Source Name/,
      {},
      { timeout: 15_000 },
    );
    expect(await screen.findByText(ENGINE_REFUSAL)).toBeInTheDocument();
    expect(field.closest('.ant-form-item')).not.toHaveTextContent(
      ENGINE_REFUSAL,
    );
  });

  it('does not check the name of a source that keeps it, with the list already cached by another form', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    countReservedNameReads();
    const { rerender } = render(
      <CreateUpdateSourceForm
        key="add"
        onFinish={vi.fn()}
        isPending={false}
        error={null}
      />,
      { wrapper },
    );
    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    // Add Source has read the list, and the client the console shares now holds it.
    await waitFor(() =>
      expect(
        testWrapper.queryClient?.getQueryData(
          QUERY_KEYS.sources.reservedNames(),
        ),
      ).toMatchObject({ items: ['alert_state', 'dlq', 'main'] }),
    );

    rerender(
      <CreateUpdateSourceForm
        key="edit"
        onFinish={onFinish}
        isPending={false}
        error={null}
        disabledFields={{ source: true }}
        initialValues={{ ...RECEIVER_SOURCE, source: 'dlq' }}
      />,
    );
    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    expect(screen.queryByText(/is a core table name/)).not.toBeInTheDocument();
  });

  it('does not read the list for a source that keeps its name', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const reads = countReservedNameReads();
    render(
      <CreateUpdateSourceForm
        onFinish={onFinish}
        isPending={false}
        error={null}
        disabledFields={{ source: true }}
        initialValues={{ ...RECEIVER_SOURCE, source: 'dlq' }}
      />,
      { wrapper },
    );

    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
      timeout: 10_000,
    });
    expect(reads.count).toBe(0);
  });
});

describe('CreateUpdateSourceForm transport', () => {
  const deployment = http.get(
    API_CONFIG_MOCKS.system.deployment.mockedUrl,
    () => HttpResponse.json({ transports: { available: ['bus'] } }),
  );

  it.each([
    { from: 'a source that inherits it', transport: null, clear: false },
    {
      from: 'a source whose choice is cleared',
      transport: 'bus' as const,
      clear: true,
    },
  ])(
    'sends no transport for $from',
    async ({ transport, clear }) => {
      server.use(deployment);
      const user = userEvent.setup();
      const onFinish = vi.fn();
      const form = (key: string) => (
        <CreateUpdateSourceForm
          key={key}
          onFinish={onFinish}
          isPending={false}
          error={null}
          initialValues={{ ...RECEIVER_SOURCE, transport }}
        />
      );
      const { rerender } = render(form('cold'), { wrapper });
      const item = async () =>
        (await screen.findByText('Transport', {}, { timeout: 15_000 })).closest(
          '.ant-form-item',
        ) as HTMLElement;
      // A second mount reads the deployment from the cache, as an edit does.
      await waitFor(() =>
        expect(testWrapper.queryClient?.isFetching()).toBe(0),
      );
      rerender(form('warm'));
      if (clear) {
        const cell = await item();
        const icon = await waitFor(() => {
          const found = cell.querySelector('.ant-select-clear');
          expect(found).not.toBeNull();
          return found as HTMLElement;
        });
        await user.click(icon);
      }
      await user.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1), {
        timeout: 10_000,
      });
      const submitted = onFinish.mock.calls[0][0] as CreateUpdateSourceFormData;
      expect(transformSourceFormDataToRequestBody(submitted)).toHaveProperty(
        'transport',
        null,
      );
    },
    30_000,
  );
});

describe('CreateUpdateSourceForm external origin', () => {
  it('offers the table settings it requires', async () => {
    server.use(...ownTableHandlers);
    render(
      <CreateUpdateSourceForm
        onFinish={vi.fn()}
        isPending={false}
        error={null}
        initialValues={{ ...RECEIVER_SOURCE, origin: 'external' }}
      />,
      { wrapper },
    );

    expect(
      await screen.findByText('Table Settings', {}, { timeout: 15_000 }),
    ).toBeInTheDocument();
  });
});

const CLONED = {
  source: 'okta',
  display_name: 'Okta',
  enabled: true,
  version: {
    schema: {
      meta_schema: 'meta/aws/cloudtrail',
      meta_schema_version: '1.0.0',
      additional_fields: 'extra/okta',
    },
    transform: { engine: 'vrl', conf: { threads: 2 } },
    views: [{ standard: 'ecs', field_map: 'ecs/shared-probe' }],
    match: { field: 'data_stream.dataset', operator: 'equals', value: 'x' },
  },
};

describe('a source being cloned', () => {
  it('sends what the original runs, holds its drawer and says what did not follow', async () => {
    const sent = vi.fn();
    let release = () => {};
    server.use(
      ...ownTableHandlers,
      http.get('/api/v1/sources/okta/versions/1.0.0', () =>
        HttpResponse.json(CLONED),
      ),
      http.get('/api/v1/sources/okta', () => HttpResponse.json(CLONED)),
      http.post('/api/v1/sources', async ({ request }) => {
        sent(await request.json());
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json({
          source: 'okta-copy',
          current: '1.0.0',
          apps_sync_error: 'the deploy repo refused the push',
        });
      }),
    );
    const user = userEvent.setup();
    render(<CloneSourceDrawer sourceName="okta" sourceVersion="1.0.0" />, {
      wrapper: buildTestWrapper()
        .withTheme()
        .withReactQuery()
        .withListSourcesProvider()
        .withWrapper(({ children }) => <App>{children}</App>).wrapper,
    });
    await user.click(await screen.findByRole('button', { name: 'Clone okta' }));
    await user.type(
      await screen.findByLabelText(/^Field(?! Map)/, {}, { timeout: 15_000 }),
      '_json.app',
    );
    await user.type(screen.getByLabelText(/^Value$/), 'copy');
    await user.click(screen.getByRole('button', { name: 'Clone Source' }));
    await waitFor(() => expect(sent).toHaveBeenCalled(), { timeout: 10_000 });

    expect(sent.mock.calls[0][0]).toMatchObject({
      source: 'okta-copy',
      schema: CLONED.version.schema,
      transform: CLONED.version.transform,
      views: CLONED.version.views,
    });
    expect(screen.getByLabelText(/^Source Name/)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();

    release();
    expect(
      await screen.findByText('the deploy repo refused the push'),
    ).toBeInTheDocument();
  }, 40_000);
});
