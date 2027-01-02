import { toPagerTotal } from '@/core/config/api/pagination';
import { CatalogueTags } from '@/core/components/CatalogueTags';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { useFetchInfiniteSourceCatalogues } from '@/core/hooks/useFetchInfiniteSourceCatalogues';
import {
  TSourceCatalogueIntake,
  TSourceCatalogueItem,
} from '@/core/hooks/useFetchInfiniteSourceCatalogues/types';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { Button, Input, Select, Tag } from 'antd';
import { ColumnsType } from 'antd/es/table';
import { useEffect, useState } from 'react';
import Highlighter from 'react-highlight-words';
import { AddFromCatalogueFormValues } from './AddFromCatalogueForm';
import {
  INTAKE_OPTIONS,
  INTAKE_OPTIONS_MAP,
  intakesWhenUnpicked,
  isKnownIntake,
} from './constants';

/** The engine refuses a catalogue create longer than this. */
export const MAX_CATALOGUE_ENTRIES = 50;

const DIGIT_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
] as const;

export const toSourceName = (entryName: string) =>
  entryName
    .replaceAll('_', '-')
    .replace(/\d/, (digit) => DIGIT_WORDS[Number(digit)] ?? digit)
    .toLowerCase()
    .slice(0, 40);

/** The intakes a create takes here. The engine refuses the fetcher one for an entry with no table schema. */
const usableIntakes = (row: TSourceCatalogueItem): string[] => {
  const intakes =
    row.runnable === false ? (row.runnable_intakes ?? []) : row.intakes;
  return row.has_schema
    ? intakes
    : intakes.filter((intake) => intake !== 'fetcher');
};

export const toSelectedEntry = (
  row: TSourceCatalogueItem,
): AddFromCatalogueFormValues => {
  const intakeOptions = usableIntakes(row);
  // An intake the console has no label for is named, so it can't be mistaken for every one listed.
  const onlyUnknown =
    intakeOptions.length === 1 && !isKnownIntake(intakeOptions[0]);
  return {
    entry: row.name,
    name: toSourceName(row.name),
    archive: false,
    intakes: row.intakes,
    intakeOptions,
    // The default intake can't run here, so the entry starts on one that can.
    ...(row.runnable === false ||
    !intakesWhenUnpicked(row.intakes).every((intake) =>
      intakeOptions.includes(intake),
    ) ||
    !intakeOptions.includes(row.default_intake) ||
    onlyUnknown
      ? {
          intake: (intakeOptions.find(isKnownIntake) ?? intakeOptions[0]) as
            TSourceCatalogueIntake | undefined,
        }
      : {}),
  };
};

/** The selected entry with the intakes its catalogue row takes now. */
const followRow = (
  selected: AddFromCatalogueFormValues,
  row: TSourceCatalogueItem,
): AddFromCatalogueFormValues => {
  const { intakes, intakeOptions, intake } = toSelectedEntry(row);
  if (
    String(selected.intakes) === String(intakes) &&
    String(selected.intakeOptions) === String(intakeOptions)
  ) {
    return selected;
  }
  const stillTaken =
    !!selected.intake && !!intakeOptions?.includes(selected.intake);
  return {
    ...selected,
    intakes,
    intakeOptions,
    intake: stillTaken ? selected.intake : intake,
  };
};

/** What a rejected entry says when the engine sends no reason. */
const UNEXPLAINED = 'This entry cannot be created on this deployment';

/** Why the engine would reject creating this entry, or undefined where it wouldn't. */
const blockedReason = (row: TSourceCatalogueItem): string | undefined => {
  if (row.availability === 'missing_variant') {
    return row.availability_reason || UNEXPLAINED;
  }
  if (usableIntakes(row).length > 0) return undefined;
  if (row.runnable === false) return row.runnable_reason || UNEXPLAINED;
  return 'It has no table schema, and a fetcher source needs one';
};

const isBlocked = (row: TSourceCatalogueItem) =>
  blockedReason(row) !== undefined;

export const AddFromCatalogueTable = ({
  selectedEntries,
  onSelectedEntriesChange = () => {},
  onUpload,
  filters = {},
}: {
  selectedEntries: AddFromCatalogueFormValues[];
  onSelectedEntriesChange?: (entries: AddFromCatalogueFormValues[]) => void;
  onUpload?: () => void;
  filters?: {
    tags?: string[];
  };
}) => {
  const [search, setSearch] = useState('');
  const [searchTags, setSearchTags] = useState<string[]>(filters.tags ?? []);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [intakeFilter, setIntakeFilter] = useState<TSourceCatalogueIntake>();
  const filterTagsKey = (filters.tags ?? []).join('\0');
  useEffect(() => {
    queueMicrotask(() => {
      setSearchTags(filterTagsKey === '' ? [] : filterTagsKey.split('\0'));
      setPage(1);
    });
  }, [filterTagsKey]);

  const {
    data: { items: entries, total_size: total, next_page_token: nextPage },
    isLoading,
    isFetchingNextPage,
    isPlaceholderData,
    isError,
    error,
    refetch,
  } = useFetchInfiniteSourceCatalogues({
    search,
    intake: intakeFilter,
    page_size: pageSize,
    tags: searchTags,
    page,
  });

  // The server already returned this page. Selected rows stay checked via
  // selectedRowKeys; mixing them into the page makes the list longer than
  // pageSize, and Ant Design then slices it again.
  const rows = entries ?? [];
  const selectionExceedsLimit = selectedEntries.length > MAX_CATALOGUE_ENTRIES;
  const nothingRunnable = rows.length > 0 && rows.every(isBlocked);

  const refreshFailed = isError && rows.length > 0;

  // A catalogue that shrank can leave the requested page past the last one.
  const settled = !isLoading && !isPlaceholderData && !isError;
  if (settled && typeof total === 'number') {
    const lastPage = Math.max(1, Math.ceil(total / pageSize));
    if (page > lastPage) setPage(lastPage);
  }
  // Without a total, the next page token alone says there is more.
  const pagerTotal = toPagerTotal(
    { total_size: total, next_page_token: nextPage, items: rows },
    page,
    pageSize,
  );

  // Held across pages, as a selected row stays blocked once its page is left.
  const [knownBlocked, setKnownBlocked] = useState(new Set<string>());
  const blockedNext = new Set(knownBlocked);
  rows.forEach((row) =>
    isBlocked(row) ? blockedNext.add(row.name) : blockedNext.delete(row.name),
  );
  if (
    blockedNext.size !== knownBlocked.size ||
    [...blockedNext].some((name) => !knownBlocked.has(name))
  ) {
    setKnownBlocked(blockedNext);
  }
  const refused = selectedEntries.filter((entry) =>
    blockedNext.has(entry.entry),
  );

  // The form builds its intake choices from the selected record, not the row.
  useEffect(() => {
    if (isPlaceholderData) return;
    const next = selectedEntries.map((selected) => {
      const row = entries?.find(({ name }) => name === selected.entry);
      return row && !isBlocked(row) ? followRow(selected, row) : selected;
    });
    if (next.some((entry, index) => entry !== selectedEntries[index])) {
      onSelectedEntriesChange(next);
    }
  }, [entries, isPlaceholderData, selectedEntries, onSelectedEntriesChange]);

  const rowsSelectedOffset = selectedEntries?.length > 0 ? 60 : 0;
  const refreshFailedOffset = refreshFailed ? 60 : 0;
  const selectionExceedsLimitOffset = selectionExceedsLimit ? 45 : 0;
  const catalogueTagsOffset = searchTags.length > 0 ? 45 : 0;
  const { componentHeight } = useSetComponentHeight({
    offset:
      300 +
      selectionExceedsLimitOffset +
      rowsSelectedOffset +
      refreshFailedOffset +
      catalogueTagsOffset,
  });

  // A wide row scrolls sideways, so the name and its Select stay pinned in view.
  const columns: ColumnsType<TSourceCatalogueItem> = rows.length
    ? [
        {
          title: 'Entry',
          dataIndex: 'name',
          key: 'name',
          width: '40%',
          fixed: 'start',
          render: (name: string, row) => {
            const reason = blockedReason(row);
            const entry = (
              <Highlighter searchWords={[search]} textToHighlight={name} />
            );
            return reason === undefined ? (
              entry
            ) : (
              <div className="max-w-80 whitespace-normal">
                <span className="opacity-50">{entry}</span>
                <div className="text-foreground/60 dark:text-dark-foreground/60 text-sm">
                  {reason}
                </div>
              </div>
            );
          },
        },
        {
          title: 'Dataset',
          dataIndex: 'dataset',
          key: 'dataset',
          width: '40%',
          render: (dataset: string, row) => {
            const [first, ...rest] = row.datasets?.length
              ? row.datasets
              : [dataset];
            if (rest.length === 0) return first;
            const others = rest.join(', ');
            return (
              <span>
                {first}
                <Tooltip title={others} trigger={['hover', 'focus']}>
                  <Button
                    type="link"
                    size="small"
                    aria-label={`${rest.length} more datasets: ${others}`}
                  >
                    +{rest.length} more
                  </Button>
                </Tooltip>
              </span>
            );
          },
        },
        {
          title: 'Arrives by',
          dataIndex: 'intakes',
          key: 'intakes',
          width: 220,
          render: (intakes: string[]) => (
            <div className="flex flex-wrap gap-2">
              {intakes.map((intake) => (
                <Tag key={intake}>
                  <Highlighter
                    searchWords={
                      intakeFilter
                        ? [
                            INTAKE_OPTIONS_MAP[
                              intakeFilter as keyof typeof INTAKE_OPTIONS_MAP
                            ] ?? intake,
                          ]
                        : []
                    }
                    textToHighlight={
                      INTAKE_OPTIONS_MAP[
                        intake as keyof typeof INTAKE_OPTIONS_MAP
                      ] ?? intake
                    }
                  />
                </Tag>
              ))}
            </div>
          ),
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-2">
      {selectionExceedsLimit && (
        <NotificationCard
          type="warning"
          title={`At most ${MAX_CATALOGUE_ENTRIES} entries can be created at once`}
        />
      )}
      {selectedEntries.length > 0 && (
        <NotificationCard
          type="info"
          title={
            <span className="whitespace-nowrap">
              {`${selectedEntries.length} entries selected`}{' '}
              <Button
                type="link"
                size="small"
                onClick={() => onSelectedEntriesChange([])}
              >
                Clear Selection
              </Button>
            </span>
          }
          action={
            <RbacProtected action={RbacProtected.rbacActions.source_write}>
              <RbacProtected.Unrestricted>
                <Button
                  type="primary"
                  onClick={onUpload}
                  disabled={
                    selectionExceedsLimit || refused.length > 0 || refreshFailed
                  }
                >
                  Review Catalogues
                </Button>
              </RbacProtected.Unrestricted>
            </RbacProtected>
          }
        />
      )}

      {refused.length > 0 && (
        <NotificationCard
          type="warning"
          title={`These selected entries can no longer be created: ${refused
            .map((entry) => entry.entry)
            .join(', ')}`}
          action={
            <Button
              onClick={() =>
                onSelectedEntriesChange(
                  selectedEntries.filter(
                    (entry) => !blockedNext.has(entry.entry),
                  ),
                )
              }
            >
              Remove them
            </Button>
          }
        />
      )}

      {nothingRunnable && (
        <NotificationCard
          type="info"
          title="This deployment cannot run any of the entries on this page"
          description={`For example: ${blockedReason(rows[0])}`}
        />
      )}

      {refreshFailed && (
        <NotificationCard
          type="error"
          title="The catalogue couldn't be refreshed"
          description={`These entries may be out of date. ${error?.message ?? ''}`}
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      )}

      <CatalogueTags
        selected={searchTags}
        onChange={(tags) => {
          setSearchTags(tags);
          setPage(1);
        }}
      />

      <Table<TSourceCatalogueItem>
        loading={isLoading || isFetchingNextPage || isPlaceholderData}
        scroll={{ y: componentHeight, x: 'max-content' }}
        locale={{
          emptyText: isError ? (
            <NotificationCard
              type="error"
              title="The catalogue couldn't be loaded"
              description={error?.message}
              action={<Button onClick={() => refetch()}>Retry</Button>}
            />
          ) : (
            !isLoading && (
              <NotificationCard
                type="default"
                title="No catalogue is mounted on this deployment, or nothing matches the filter."
              />
            )
          ),
        }}
        rowSelection={{
          selectedRowKeys: selectedEntries.map((entry) => entry.entry),
          preserveSelectedRowKeys: true,
          // Rows held over from the last request can't be picked.
          getCheckboxProps: (row) => ({
            disabled: isPlaceholderData || refreshFailed || isBlocked(row),
          }),
          onChange: (selectedRowKeys, selectedRows) => {
            const previous = new Map(
              selectedEntries.map((entry) => [entry.entry, entry]),
            );
            const seen = new Set<string>();
            const next: AddFromCatalogueFormValues[] = [];
            selectedRowKeys.forEach((key, index) => {
              const id = String(key);
              if (!id || seen.has(id)) return;
              seen.add(id);
              const existing = previous.get(id);
              if (existing) {
                next.push(existing);
                return;
              }
              const row = selectedRows[index];
              if (row?.name) next.push(toSelectedEntry(row));
            });
            onSelectedEntriesChange(next);
          },
        }}
        title={() => (
          <div className="flex justify-between items-center gap-4">
            <span className="font-medium whitespace-nowrap">
              {typeof total === 'number'
                ? `${rows.length} of ${Math.max(total, rows.length)} entries shown`
                : `${rows.length} entries shown`}
            </span>
            {/* A search is nothing a drawer could lose, so it doesn't mark one changed. */}
            <div
              className="flex items-center gap-2"
              onInput={(event) => event.stopPropagation()}
            >
              <Input.Search
                placeholder="Search by name or dataset"
                allowClear
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />

              <Select
                className="w-96"
                placeholder="Select intake"
                allowClear
                value={intakeFilter}
                onChange={(value) => {
                  setIntakeFilter(value);
                  setPage(1);
                }}
                options={INTAKE_OPTIONS}
              />
            </div>
          </div>
        )}
        rowKey="name"
        columns={columns}
        dataSource={rows}
        onChange={({ current, pageSize }) => {
          if (current) {
            setPage(current);
          }
          if (pageSize) {
            setPageSize(pageSize);
          }
        }}
        pagination={{
          pageSize: pageSize,
          total: pagerTotal,
          current: page,
        }}
      />
    </div>
  );
};
