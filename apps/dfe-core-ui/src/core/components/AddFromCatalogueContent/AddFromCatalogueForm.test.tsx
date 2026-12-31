import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { SOURCE_NAME_VALIDATOR } from '@/core/validationSchemas/source.validation';
import { render, screen, waitFor, within } from '@testing-library/react';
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
import { AddFromCatalogueForm } from './AddFromCatalogueForm';
import { INTAKE_OPTIONS, unpickedIntakeLabel } from './constants';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const testWrapper = buildTestWrapper().withTheme().withReactQuery();
const { wrapper } = testWrapper;

describe('AddFromCatalogueForm', () => {
  it.each([
    { picked: 'beats', offered: ['beats', 'fetcher'], shown: 'Beats' },
    { offered: ['beats', 'fetcher'], shown: 'Pulled by a fetcher' },
    { offered: ['receiver'], shown: 'Pushed to the receiver' },
    { offered: ['beats', 'windows_event'], shown: 'All intakes' },
    { offered: ['carrier'], shown: 'carrier' },
    { offered: null, shown: 'All intakes' },
  ] as const)(
    'shows $shown for $picked of $offered',
    ({ offered, shown, ...row }) => {
      render(
        <AddFromCatalogueForm
          initialValues={[
            {
              entry: 'okta',
              name: 'okta-logs',
              intake: 'picked' in row ? row.picked : undefined,
              transport: 'bus',
              intakeOptions: offered && [...offered],
              archive: false,
            },
          ]}
        />,
        { wrapper },
      );

      expect(screen.getByText('okta')).toBeInTheDocument();
      expect(screen.getByText(shown)).toBeInTheDocument();
    },
  );

  it('sends no intake until one is picked, and none once it is cleared', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const row = {
      entry: 'windows',
      name: 'windows',
      transport: 'bus' as const,
      archive: false,
    };
    render(
      <AddFromCatalogueForm
        initialValues={[
          { ...row, intakeOptions: ['hyperi_agent', 'windows_event'] },
        ]}
        onFinish={onFinish}
      />,
      { wrapper },
    );
    const upload = async () => {
      onFinish.mockClear();
      await user.click(
        screen.getByRole('button', { name: 'Upload Catalogues' }),
      );
      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
      // As the request body has it.
      return JSON.parse(JSON.stringify(onFinish.mock.calls[0][0]));
    };
    const cellOf = (text: string) =>
      within(screen.getByText(text).closest('td') as HTMLElement);

    expect(await upload()).toEqual([row]);

    const cell = cellOf('All intakes');
    await user.click(cell.getByRole('button'));
    await user.click(cell.getByRole('combobox'));
    const label = 'Sent by Fluent Bit, NXLog or OpenTelemetry';
    const options = await screen.findAllByText(label);
    await user.click(options[options.length - 1]);
    expect(await upload()).toEqual([{ ...row, intake: 'windows_event' }]);

    await user.click(cell.getByRole('button'));
    const clear = document.querySelector('.ant-select-clear') as HTMLElement;
    await user.pointer({ keys: '[MouseLeft]', target: clear });
    expect(cell.getByText('All intakes')).toBeInTheDocument();
    expect(await upload()).toEqual([row]);
  });

  it('opens an invalid source name for editing and keeps the upload', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(
      <AddFromCatalogueForm
        initialValues={[
          {
            entry: 'okta',
            name: 'Bad Name',
            intake: 'beats',
            transport: 'bus',
            intakeOptions: ['beats'],
            archive: false,
          },
        ]}
        onFinish={onFinish}
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    expect(
      await screen.findByText(
        SOURCE_NAME_VALIDATOR.regexMessage('Source name'),
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen
          .getAllByRole('textbox')
          .some((input) => (input as HTMLInputElement).value === 'Bad Name'),
      ).toBe(true);
    });
    expect(onFinish).not.toHaveBeenCalled();
  });

  it.each(INTAKE_OPTIONS)(
    'offers and uploads the $value intake',
    async ({ value, label }) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      const other = value === 'beats' ? 'fetcher' : 'beats';
      const row = {
        entry: 'macos-audit',
        name: 'macos-audit',
        intake: value,
        transport: 'bus' as const,
        archive: false,
      };
      render(
        <AddFromCatalogueForm
          initialValues={[{ ...row, intakeOptions: [value, other] }]}
          onFinish={onFinish}
        />,
        { wrapper },
      );

      const cell = screen.getByText(label).closest('td') as HTMLElement;
      await user.click(within(cell).getByRole('button'));
      expect(within(cell).getByText(label)).toBeInTheDocument();
      await user.click(
        screen.getByRole('button', { name: 'Upload Catalogues' }),
      );

      await waitFor(() => expect(onFinish).toHaveBeenCalledWith([row]));
    },
  );

  it.each([[['beats', 'fetcher']], [['beats', 'carrier']]])(
    'uploads an intake picked from %j with no accept click',
    async (offered) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      const row = {
        entry: 'okta',
        name: 'okta',
        transport: 'bus' as const,
        archive: false,
      };
      render(
        <AddFromCatalogueForm
          initialValues={[{ ...row, intakeOptions: offered }]}
          onFinish={onFinish}
        />,
        { wrapper },
      );

      const cell = screen
        .getByText(unpickedIntakeLabel(offered))
        .closest('td') as HTMLElement;
      await user.click(within(cell).getByRole('button', { name: 'Edit' }));
      await user.click(within(cell).getByRole('combobox'));
      await user.click(await screen.findByTitle('Beats'));
      await user.click(
        screen.getByRole('button', { name: 'Upload Catalogues' }),
      );

      await waitFor(() =>
        expect(onFinish).toHaveBeenCalledWith([{ ...row, intake: 'beats' }]),
      );
    },
  );

  it('uploads an intake the console has no label for, shown by its name', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const row = {
      entry: 'okta',
      name: 'okta',
      intake: 'carrier' as 'beats',
      transport: 'bus' as const,
      archive: false,
    };
    render(
      <AddFromCatalogueForm
        initialValues={[
          {
            ...row,
            intakes: ['fetcher', 'carrier'],
            intakeOptions: ['carrier'],
          },
        ]}
        onFinish={onFinish}
      />,
      { wrapper },
    );

    expect(screen.getByText('carrier')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledWith([row]));
  });

  it.each([
    {
      why: 'the engine would then take a fetcher it refuses',
      intakes: ['fetcher', 'beats', 'receiver'],
      intakeOptions: ['beats', 'receiver'],
      clears: 0,
    },
    {
      why: 'the engine can run the fetcher it then takes',
      intakes: ['fetcher', 'beats'],
      intakeOptions: ['fetcher', 'beats'],
      clears: 1,
    },
    {
      why: 'no fetcher is listed',
      intakes: ['beats', 'receiver'],
      intakeOptions: ['beats', 'receiver'],
      clears: 1,
    },
  ])(
    'offers $clears clear buttons where $why',
    async ({ intakes, intakeOptions, clears }) => {
      const user = userEvent.setup();
      render(
        <AddFromCatalogueForm
          initialValues={[
            {
              entry: 'okta',
              name: 'okta',
              intake: 'beats',
              transport: 'bus',
              archive: false,
              intakes,
              intakeOptions,
            },
          ]}
        />,
        { wrapper },
      );
      const cell = screen.getByText('Beats').closest('td') as HTMLElement;

      await user.click(within(cell).getByRole('button', { name: 'Edit' }));

      expect(cell.querySelectorAll('.ant-select-clear')).toHaveLength(clears);
    },
  );

  it('offers every intake again after one was picked by search', async () => {
    const user = userEvent.setup();
    render(
      <AddFromCatalogueForm
        initialValues={[
          {
            entry: 'okta',
            name: 'okta',
            transport: 'bus',
            archive: false,
            intakeOptions: ['beats', 'fetcher'],
          },
        ]}
      />,
      { wrapper },
    );
    const cell = screen
      .getByText('Pulled by a fetcher')
      .closest('td') as HTMLElement;
    await user.click(within(cell).getByRole('button', { name: 'Edit' }));
    await user.type(within(cell).getByRole('combobox'), 'fetch');
    await user.click(await screen.findByTitle('Pulled by a fetcher'));

    await user.click(within(cell).getByRole('button', { name: 'Edit' }));
    await user.click(within(cell).getByRole('combobox'));

    expect(await screen.findByTitle('Beats')).toBeInTheDocument();
  });

  it('uploads entries that satisfy the schema', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const entries = [
      {
        entry: 'okta',
        name: 'okta-logs',
        intake: 'beats' as const,
        transport: 'bus' as const,
        intakeOptions: ['beats', 'fetcher'],
        archive: false,
      },
    ];
    render(
      <AddFromCatalogueForm initialValues={entries} onFinish={onFinish} />,
      { wrapper },
    );

    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    const { intakeOptions: _intakeOptions, ...submitted } = entries[0];
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith([submitted]));
  });

  it('drops a removed row from the selection', async () => {
    const user = userEvent.setup();
    const onSelectedEntriesChange = vi.fn();
    const entries = [
      {
        entry: 'okta',
        name: 'okta',
        intake: 'beats' as const,
        transport: 'bus' as const,
        archive: false,
      },
      {
        entry: 'aws',
        name: 'aws',
        intake: 'fetcher' as const,
        transport: 'bus' as const,
        archive: false,
      },
    ];
    render(
      <AddFromCatalogueForm
        initialValues={entries}
        onSelectedEntriesChange={onSelectedEntriesChange}
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('button', { name: 'Remove okta' }));

    expect(onSelectedEntriesChange).toHaveBeenCalledWith([entries[1]]);
    expect(screen.queryByText('okta')).not.toBeInTheDocument();
    expect(screen.getAllByText('aws').length).toBeGreaterThan(0);
  });
});

describe('AddFromCatalogueForm reserved names', () => {
  const entry = (name: string) => ({
    entry: name,
    name,
    intake: 'beats' as const,
    transport: 'bus' as const,
    archive: false,
  });

  const answerReservedNames = (respond: () => Response) => {
    const reads = { count: 0 };
    server.use(
      http.get('/api/v1/sources/reserved-names', () => {
        reads.count += 1;
        return respond();
      }),
    );
    return reads;
  };

  const listOf = (items: string[]) => () =>
    HttpResponse.json({
      items,
      total_size: items.length,
      next_page_token: null,
    });

  /** The list is in the cache, so the Upload click is judged against it. */
  const listLoaded = () =>
    waitFor(() =>
      expect(
        testWrapper.queryClient?.getQueryData(
          QUERY_KEYS.sources.reservedNames(),
        ),
      ).toBeDefined(),
    );

  it('refuses a catalogue name the core schema owns a table of, and opens that name for editing', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const reads = answerReservedNames(listOf(['dlq', 'main']));
    render(
      <AddFromCatalogueForm
        initialValues={[entry('okta-logs'), entry('dlq')]}
        onFinish={onFinish}
      />,
      { wrapper },
    );
    await listLoaded();

    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    expect(
      await screen.findByText('dlq is a core table name. Pick another name.'),
    ).toBeInTheDocument();
    // Only the row that is reserved is refused, and its name is open to change.
    expect(screen.queryByText(/okta-logs is a core table name/)).toBeNull();
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('textbox')
          .filter((input) => (input as HTMLInputElement).value === 'dlq'),
      ).toHaveLength(1),
    );
    expect(onFinish).not.toHaveBeenCalled();
    expect(reads.count).toBe(1);
  });

  it('uploads once the reserved name is changed', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    answerReservedNames(listOf(['dlq']));
    render(
      <AddFromCatalogueForm
        initialValues={[entry('dlq')]}
        onFinish={onFinish}
      />,
      { wrapper },
    );
    await listLoaded();
    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    const name = await screen.findByDisplayValue('dlq');
    await user.clear(name);
    await user.type(name, 'dlq-audit');
    // The editor ends in two icon buttons: cancel, then accept.
    const buttons = within(
      name.closest('div.flex') as HTMLElement,
    ).getAllByRole('button');
    await user.click(buttons[buttons.length - 1]);
    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(onFinish.mock.calls[0][0][0].name).toBe('dlq-audit');
  });

  it('leaves the upload to the engine when the list cannot be read', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const reads = answerReservedNames(
      () => new HttpResponse(null, { status: 403 }),
    );
    render(
      <AddFromCatalogueForm
        initialValues={[entry('dlq')]}
        onFinish={onFinish}
      />,
      { wrapper },
    );
    await waitFor(() => expect(reads.count).toBe(1));

    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  });
});

describe('AddFromCatalogueForm typed values', () => {
  const okta = {
    entry: 'okta',
    name: 'okta',
    intake: 'beats' as const,
    archive: false,
  };
  const cellAt = (column: number) =>
    within(screen.getAllByRole('row')[1].querySelectorAll('td')[column]);
  const retype = async (user: ReturnType<typeof userEvent.setup>) => {
    const cell = cellAt(2);
    await user.click(cell.getByRole('button', { name: 'Edit' }));
    const input = cell.getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'okta-prod');
    return cell;
  };

  it.each(['Enter', 'the upload button'])(
    'uploads a typed name not yet accepted, on %s',
    async (how) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      render(
        <AddFromCatalogueForm initialValues={[okta]} onFinish={onFinish} />,
        { wrapper },
      );

      await retype(user);
      if (how === 'Enter') await user.keyboard('{Enter}');
      else {
        await user.click(
          screen.getByRole('button', { name: 'Upload Catalogues' }),
        );
      }

      await waitFor(() =>
        expect(onFinish).toHaveBeenCalledWith([{ ...okta, name: 'okta-prod' }]),
      );
    },
  );

  it.each([
    { leave: 'Back', kept: 'okta-prod' },
    { leave: 'Cancel', kept: 'okta' },
  ])('keeps $kept when the name is left by $leave', async ({ leave, kept }) => {
    const user = userEvent.setup();
    const onSelectedEntriesChange = vi.fn();
    render(
      <AddFromCatalogueForm
        initialValues={[okta]}
        onSelectedEntriesChange={onSelectedEntriesChange}
      />,
      { wrapper },
    );

    const cell = await retype(user);
    if (leave === 'Cancel') {
      await user.click(cell.getByRole('button', { name: 'Cancel' }));
    }
    await user.click(screen.getByRole('button', { name: /Back/ }));

    expect(onSelectedEntriesChange).toHaveBeenCalledWith([
      expect.objectContaining({ name: kept }),
    ]);
  });

  it('holds every row while the upload is in flight', () => {
    render(<AddFromCatalogueForm initialValues={[okta]} isPending />, {
      wrapper,
    });

    expect(screen.getByRole('button', { name: 'Remove okta' })).toBeDisabled();
    for (const edit of screen.getAllByRole('button', { name: 'Edit' })) {
      expect(edit).toBeDisabled();
    }
  });

  it.each([
    {
      offers: 'an intake the console has no label for',
      listed: ['fetcher', 'carrier'],
      typed: '',
      option: 'carrier',
    },
    {
      offers: 'an intake found by its label',
      listed: ['beats', 'windows_event'],
      typed: 'Fluent',
      option: 'Sent by Fluent Bit, NXLog or OpenTelemetry',
    },
  ])('offers $offers', async ({ listed, typed, option }) => {
    const user = userEvent.setup();
    render(
      <AddFromCatalogueForm
        initialValues={[{ ...okta, intake: undefined, intakeOptions: listed }]}
      />,
      { wrapper },
    );
    const cell = cellAt(3);
    await user.click(cell.getByRole('button', { name: 'Edit' }));
    await user.click(cell.getByRole('combobox'));
    if (typed) await user.type(cell.getByRole('combobox'), typed);

    expect(await screen.findByTitle(option)).toBeInTheDocument();
  });

  it.each([
    {
      where: 'naming none takes a refused intake',
      offered: ['receiver', 'fetcher'],
      listed: ['beats', 'receiver'],
      clearable: false,
    },
    {
      where: 'every listed intake runs',
      offered: ['beats', 'receiver'],
      listed: ['beats', 'receiver'],
      clearable: true,
    },
  ])(
    'lets the intake be cleared: $clearable, where $where',
    async ({ offered, listed, clearable }) => {
      const user = userEvent.setup();
      render(
        <AddFromCatalogueForm
          initialValues={[
            {
              ...okta,
              intake: 'receiver',
              intakes: listed,
              intakeOptions: offered,
            },
          ]}
        />,
        { wrapper },
      );
      await user.click(cellAt(3).getByRole('button', { name: 'Edit' }));

      expect(document.querySelector('.ant-select-clear') !== null).toBe(
        clearable,
      );
    },
  );
});
