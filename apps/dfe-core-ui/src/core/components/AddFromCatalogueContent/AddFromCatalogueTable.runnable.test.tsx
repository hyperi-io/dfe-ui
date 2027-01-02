import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { TSourceCatalogueItem } from '@/core/hooks/useFetchInfiniteSourceCatalogues/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AddFromCatalogueTable } from './AddFromCatalogueTable';

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterAll(() => server.close());

const { catalogue } = vi.hoisted(() => ({ catalogue: vi.fn() }));

vi.mock('@/core/hooks/useFetchInfiniteSourceCatalogues', () => ({
  useFetchInfiniteSourceCatalogues: () => catalogue(),
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const REASON = 'needs a per-source app, which a gRPC deployment does not run';

const entry = (name: string, runnable: boolean): TSourceCatalogueItem => ({
  name,
  package: 'pkg',
  data_stream: 'stream',
  dataset: 'dataset',
  datasets: ['dataset'],
  intakes: ['beats'],
  default_intake: 'beats',
  has_schema: true,
  variants: [],
  availability: 'available',
  availability_reason: '',
  runnable,
  runnable_reason: runnable ? '' : REASON,
  runnable_intakes: runnable ? ['beats'] : [],
});

const listed = (items: TSourceCatalogueItem[]) =>
  catalogue.mockReturnValue({
    data: { items, total_size: items.length },
    isLoading: false,
    isFetchingNextPage: false,
  });

describe('AddFromCatalogueTable runnable', () => {
  beforeEach(() => catalogue.mockReset());

  it('disables an entry the engine cannot run and says why in its row', () => {
    listed([entry('can-run', true), entry('cannot-run', false)]);
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(screen.getByLabelText('Select row 1')).toBeEnabled();
    expect(screen.getByLabelText('Select row 2')).toBeDisabled();
    expect(
      screen.getByRole('row', { name: new RegExp(`cannot-run.*${REASON}`) }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        'This deployment cannot run any of the entries on this page',
      ),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      change: 'can no longer run the intake picked',
      update: { runnable: false, runnable_intakes: ['receiver'] },
      picked: 'fetcher' as const,
    },
    {
      change: 'lost the schema the picked intake needs',
      update: { has_schema: false },
      picked: 'fetcher' as const,
    },
    {
      change: 'can no longer run the intake none picked takes',
      update: { runnable: false, runnable_intakes: ['receiver'] },
      picked: undefined,
    },
  ])(
    'moves a selected entry that $change to one it takes',
    ({ update, picked }) => {
      const both = ['fetcher', 'receiver'];
      const selected = {
        entry: 'can-run',
        name: 'renamed',
        archive: true,
        intake: picked,
        intakes: both,
        intakeOptions: both,
      };
      listed([
        {
          ...entry('can-run', true),
          intakes: both,
          default_intake: 'fetcher',
          runnable_intakes: both,
          ...update,
        },
      ]);
      const onSelectedEntriesChange = vi.fn();
      render(
        <AddFromCatalogueTable
          selectedEntries={[selected]}
          onSelectedEntriesChange={onSelectedEntriesChange}
        />,
        { wrapper },
      );

      expect(onSelectedEntriesChange).toHaveBeenLastCalledWith([
        { ...selected, intake: 'receiver', intakeOptions: ['receiver'] },
      ]);
    },
  );

  it.each([
    {
      why: 'the deployed transform lacks its variant',
      change: {
        availability: 'missing_variant' as const,
        availability_reason: 'the deployed transform has no such variant',
      },
      reason: 'the deployed transform has no such variant',
    },
    {
      why: 'a fetcher source has no table schema',
      change: {
        intakes: ['fetcher'],
        default_intake: 'fetcher' as const,
        has_schema: false,
      },
      reason: 'It has no table schema, and a fetcher source needs one',
    },
    {
      why: 'the engine refuses it and gives no reason',
      change: { runnable: false, runnable_reason: '', runnable_intakes: [] },
      reason: 'This entry cannot be created on this deployment',
    },
    {
      why: 'the refusal omits both its reason and its intakes',
      change: {
        runnable: false,
        runnable_reason: undefined as unknown as string,
        runnable_intakes: undefined as unknown as string[],
      },
      reason: 'This entry cannot be created on this deployment',
    },
    {
      why: 'a missing variant comes with no reason',
      change: {
        availability: 'missing_variant' as const,
        availability_reason: '',
      },
      reason: 'This entry cannot be created on this deployment',
    },
  ])('disables an entry where $why', ({ change, reason }) => {
    listed([entry('fine', true), { ...entry('refused', true), ...change }]);
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(screen.getByLabelText('Select row 1')).toBeEnabled();
    expect(screen.getByLabelText('Select row 2')).toBeDisabled();
    expect(screen.getByText(reason)).toBeInTheDocument();
  });

  it('starts an entry with no table schema on an intake other than the fetcher', async () => {
    const onSelected = vi.fn();
    listed([
      {
        ...entry('no-schema', true),
        intakes: ['fetcher', 'receiver'],
        default_intake: 'fetcher',
        has_schema: false,
      },
    ]);
    render(
      <AddFromCatalogueTable
        selectedEntries={[]}
        onSelectedEntriesChange={onSelected}
      />,
      { wrapper },
    );

    await userEvent.setup().click(screen.getByLabelText('Select row 1'));

    expect(onSelected).toHaveBeenCalledWith([
      expect.objectContaining({
        intake: 'receiver',
        intakeOptions: ['receiver'],
      }),
    ]);
  });

  it.each([
    {
      why: 'the only usable intake is one the console has no label for',
      change: {
        intakes: ['fetcher', 'carrier'],
        default_intake: 'fetcher' as const,
        has_schema: false,
      },
    },
    {
      why: 'the only runnable intake is unknown and the default is not',
      change: {
        runnable: false,
        intakes: ['beats', 'carrier'],
        runnable_intakes: ['carrier'],
      },
    },
  ])('sends the raw intake where $why', async ({ change }) => {
    const onSelected = vi.fn();
    listed([{ ...entry('newer', true), ...change }]);
    render(
      <AddFromCatalogueTable
        selectedEntries={[]}
        onSelectedEntriesChange={onSelected}
      />,
      { wrapper },
    );

    await userEvent.setup().click(screen.getByLabelText('Select row 1'));

    expect(onSelected).toHaveBeenCalledWith([
      expect.objectContaining({ intake: 'carrier' }),
    ]);
  });

  it('says a refresh failed over cached rows and reads again on Try again', async () => {
    const refetch = vi.fn();
    catalogue.mockReturnValue({
      data: { items: [entry('cached', true)], total_size: 1 },
      isError: true,
      refetch,
    });
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(screen.getByText('cached')).toBeInTheDocument();
    expect(
      screen.getByText("The catalogue couldn't be refreshed"),
    ).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('reaches every dataset of an entry from the keyboard', async () => {
    listed([
      {
        ...entry('many', true),
        datasets: ['pkg.first', 'pkg.second', 'pkg.third'],
      },
    ]);
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(screen.getByText('pkg.first')).toBeInTheDocument();
    const more = screen.getByRole('button', {
      name: '2 more datasets: pkg.second, pkg.third',
    });
    expect(more).toHaveTextContent('+2 more');
    const user = userEvent.setup();
    for (let i = 0; i < 20 && document.activeElement !== more; i += 1) {
      await user.tab();
    }
    expect(more).toHaveFocus();
    expect(
      await screen.findByText('pkg.second, pkg.third'),
    ).toBeInTheDocument();
  });

  it('says so once when nothing listed can run', () => {
    listed([entry('a', false), entry('b', false)]);
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(
      screen.getByText(
        'This deployment cannot run any of the entries on this page',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(`For example: ${REASON}`)).toBeInTheDocument();
    expect(screen.getByLabelText('Select row 1')).toBeDisabled();
    expect(screen.getByLabelText('Select row 2')).toBeDisabled();
  });

  it('offers an entry with another intake that can run, already on that intake', async () => {
    const onSelected = vi.fn();
    listed([
      {
        ...entry('pushed', false),
        intakes: ['fetcher', 'beats', 'receiver'],
        runnable_intakes: ['beats', 'receiver'],
      },
    ]);
    render(
      <AddFromCatalogueTable
        selectedEntries={[]}
        onSelectedEntriesChange={onSelected}
      />,
      { wrapper },
    );

    await userEvent.setup().click(screen.getByLabelText('Select row 1'));

    expect(onSelected).toHaveBeenCalledWith([
      expect.objectContaining({
        intake: 'beats',
        intakeOptions: ['beats', 'receiver'],
      }),
    ]);
  });

  it('says a failed load is one and reads it again on Retry', async () => {
    const refetch = vi.fn();
    catalogue.mockReturnValue({
      data: { items: [], total_size: 0 },
      isError: true,
      refetch,
    });
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(
      screen.getByText("The catalogue couldn't be loaded"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No catalogue is mounted/)).toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});

describe('AddFromCatalogueTable against a changing catalogue', () => {
  beforeEach(() => catalogue.mockReset());

  const answer = (result: object) =>
    catalogue.mockReturnValue({
      data: { items: [entry('okta', true)], total_size: 1 },
      isLoading: false,
      isFetchingNextPage: false,
      ...result,
    });
  const selected = [{ entry: 'okta', name: 'okta', archive: false }];

  it('holds the selection while the previous rows are still shown', () => {
    answer({ isPlaceholderData: true });
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(screen.getByLabelText('Select row 1')).toBeDisabled();
  });

  it('holds review on a selected entry the refreshed list refuses', async () => {
    answer({ data: { items: [entry('okta', false)], total_size: 1 } });
    const onSelectedEntriesChange = vi.fn();
    render(
      <AddFromCatalogueTable
        selectedEntries={selected}
        onSelectedEntriesChange={onSelectedEntriesChange}
      />,
      { wrapper },
    );

    expect(
      screen.getByText('These selected entries can no longer be created: okta'),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Review Catalogues' }),
    ).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove them' }));
    expect(onSelectedEntriesChange).toHaveBeenCalledWith([]);
  });

  it.each([
    { shows: 'a failed load', items: [] },
    { shows: 'a failed refresh', items: [entry('okta', true)] },
  ])('says why, on $shows', ({ items }) => {
    answer({
      data: { items, total_size: items.length },
      isError: true,
      error: new Error('the catalogue is not readable'),
    });
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(
      screen.getByText(/the catalogue is not readable/),
    ).toBeInTheDocument();
  });

  it('offers the next page where the engine sends no total', () => {
    answer({
      data: { items: [entry('okta', true)], next_page_token: 'more' },
    });
    render(<AddFromCatalogueTable selectedEntries={[]} />, { wrapper });

    expect(screen.getByText('1 entries shown')).toBeInTheDocument();
    expect(screen.getByTitle('Next Page')).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });
});
