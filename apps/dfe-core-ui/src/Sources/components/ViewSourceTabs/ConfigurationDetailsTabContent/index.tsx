import { AceEditor } from '@/core/components/AceEditor';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { SimpleCollapse } from '@/core/components/SimpleCollapse';
import { YAML_POSTFIX } from '@/core/config/environmentVariables';
import { useFetchSystemDefaults } from '@/Sources/hooks/useFetchSystemDefaults';
import { cn } from '@/core/utils/style';
import { FETCHER_TOPIC_LABELS } from '@/Sources/components/CreateUpdateSourceForm/sourceForm.schema';
import {
  DefaultOrOverride,
  ttlDaysText,
} from '@/Sources/components/DefaultOverride';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import {
  COMMON_HEADER_DIR,
  commonHeaderName,
} from '@/Sources/utils/commonHeader';
import { describeMatch, TSourceMatch } from '@/Sources/utils/sourceMatch';
import { stringifyFetcherConfig } from '@/Sources/utils/transformSourceData/helpers';
import { IconCircleCheck, IconCircleX, IconLink } from '@repo/dfe-icons';
import Link from 'next/link';
import { Fragment } from 'react';
import { ViewDetailsModal, viewName } from './ViewDetailsModal';

const dataListTermStyle =
  'font-medium text-foreground/40 dark:text-dark-foreground/40';
const formCollapseTitleStyle =
  'font-medium text-foreground/60 dark:text-dark-foreground/60';
// Two label and value pairs a line, or one where the pane is too narrow for two.
const pairedListStyle = cn(
  'grid gap-x-6 gap-y-1 [&_dd]:wrap-anywhere',
  'grid-cols-[155px_1fr] @2xl:grid-cols-[155px_1fr_155px_1fr]',
);
const EmptyData = () => (
  <span className="text-foreground/40 dark:text-dark-foreground/40">None</span>
);

const ORIGIN_LABELS = {
  receiver: 'Receiver',
  fetcher: 'Fetcher',
  external: 'External',
} as const;

/** A schema page opens the current version of a schema whose pin is left out. */
const schemaHref = (
  page: 'meta-schemas' | 'other-schemas',
  path: string,
  version?: string | null,
) => {
  const query = new URLSearchParams({ schema_path: path });
  if (version) query.set('schema_version', version);
  return `/schemas/${page}?${query.toString()}`;
};

/** A path that wraps after a separator before it wraps inside a word. */
const BreakablePath = ({ path }: { path: string }) =>
  path.split(/(?<=[/_-])/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));

/** How a group joins its parts, worded as the source editor's header reads. */
const groupHeading = (match: TSourceMatch) => {
  if (match.all?.length) {
    return match.negate ? 'Not all of these' : 'All of these';
  }
  return match.negate ? 'None of these' : 'Any of these';
};

/** A match as nested lists, one condition a line, so a long tree reads the way it was built. */
const MatchTree = ({ match }: { match: TSourceMatch }) => {
  const parts = match.all?.length ? match.all : match.any;
  if (!parts?.length) {
    return (
      <span className="font-mono break-words">{describeMatch(match)}</span>
    );
  }
  return (
    <div className="flex flex-col gap-0.5">
      <span>{groupHeading(match)}</span>
      <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5">
        {parts.map((part, index) => (
          <li key={index}>
            <MatchTree match={part} />
          </li>
        ))}
      </ul>
    </div>
  );
};

const formatDeployedDescription = ({
  sourceName,
  deployed_version,
  selected_version,
}: {
  sourceName: string;
  deployed_version?: string | null;
  selected_version: string;
}) => {
  if (!deployed_version) {
    return (
      <span className="text-foreground/40 dark:text-dark-foreground/40">
        No version deployed
      </span>
    );
  }

  if (deployed_version === selected_version) {
    return (
      <span className="flex items-center gap-2 text-foreground dark:text-dark-foreground">
        <IconCircleCheck className="text-success h-4 w-4" /> Selected version is
        deployed
      </span>
    );
  }

  return (
    <span className="flex items-center gap-2 text-foreground dark:text-dark-foreground">
      <IconCircleX className="text-error h-4 w-4" /> Selected version is not
      deployed{' '}
      {deployed_version && (
        <Link
          className="hover:underline text-foreground/40! dark:text-dark-foreground/40! flex items-center"
          href={`/sources?source_name=${sourceName}&source_version=${deployed_version}`}
        >
          <IconLink className="mr-0.5" />
          View Deployed
        </Link>
      )}
    </span>
  );
};
export const ConfigurationDetailsTabContent = ({
  source: sourceName,
  display_name,
  description,
  deployed_version,

  selected: selected_version,
  version: {
    header,
    schema,
    transform,
    match: storedMatch,
    when,
    fetcher,
    source_build,
    views,
    origin,
  },
}: TSourceVersionDetail) => {
  const match = storedMatch as TSourceMatch | null | undefined;
  const hasSchema = schema?.meta_schema || header?.type;
  const isFetcherOrigin = Object.keys(fetcher ?? {}).length > 0;
  const isGrouped = !!match && !!(match.all?.length || match.any?.length);
  const hasReceiverRule = !!match?.field || isGrouped || !!when;
  const hasOrigin = hasReceiverRule || isFetcherOrigin;
  // A core source such as main has neither, and the engine reports no origin for it.
  const receiverOrNone = hasReceiverRule ? 'Receiver' : null;
  const derivedOrigin = isFetcherOrigin ? 'Fetcher' : receiverOrNone;
  const originLabel = origin ? ORIGIN_LABELS[origin] : derivedOrigin;
  const hasViews = views && views.length > 0;
  const fetcherConfig = stringifyFetcherConfig(fetcher?.config);
  const headerName = header?.type ? commonHeaderName(header.type) : '';

  const {
    data: systemDefaults,
    error: systemDefaultsError,
    refetch: refetchSystemDefaults,
  } = useFetchSystemDefaults();

  const isMainSource = sourceName === 'main';

  return (
    <CustomScrollbar className="@container" innerPadding={false}>
      {systemDefaultsError && (
        <div className="mb-4 shrink-0">
          <ReadErrorNotice
            title="Could not read the deployment defaults"
            error={systemDefaultsError}
            onRetry={() => void refetchSystemDefaults()}
          />
        </div>
      )}
      <dl className="grid grid-cols-[155px_1fr] gap-x-6 gap-y-1 mb-4">
        <dt className={dataListTermStyle}>File Pathname:</dt>
        <dd>{sourceName}</dd>

        <dt className={dataListTermStyle}>Display Name:</dt>
        <dd>{display_name ? display_name : <EmptyData />}</dd>

        <dt className={dataListTermStyle}>Description:</dt>
        <dd>{description ? description : <EmptyData />}</dd>

        <dt className={dataListTermStyle}>Deployed Version:</dt>
        <dd>
          {formatDeployedDescription({
            sourceName,
            deployed_version,
            selected_version,
          })}
        </dd>

        <dt className={dataListTermStyle}>Build Status:</dt>
        <dd>{source_build ? 'Build Executed' : <EmptyData />}</dd>

        {!isMainSource && (
          <>
            <dt className={dataListTermStyle}>Origin:</dt>
            <dd>{originLabel ?? <EmptyData />}</dd>
          </>
        )}
      </dl>
      {hasSchema && (
        <SimpleCollapse
          classNames={{
            container: 'px-0',
            title: formCollapseTitleStyle,
          }}
          title="Schema"
          defaultOpen={true}
        >
          <dl className={pairedListStyle}>
            {header?.type && (
              <>
                <dt className={dataListTermStyle}>Header Type:</dt>
                <dd>
                  <Link
                    className="hover:underline text-foreground! dark:text-dark-foreground! flex items-center"
                    href={schemaHref(
                      'other-schemas',
                      `${COMMON_HEADER_DIR}${headerName}`,
                      header.version,
                    )}
                  >
                    <IconLink className="text-foreground/40 dark:text-dark-foreground/40 mr-0.5" />
                    <span className="text-foreground/40 dark:text-dark-foreground/40">
                      {COMMON_HEADER_DIR}
                    </span>
                    {headerName}
                    {YAML_POSTFIX}
                  </Link>
                </dd>
                <dt className={dataListTermStyle}>Header Version:</dt>
                <dd>{header.version}</dd>
              </>
            )}
            {schema?.meta_schema ? (
              <>
                <dt className={dataListTermStyle}>Meta Schema:</dt>
                <dd>
                  <Link
                    className="hover:underline text-foreground! dark:text-dark-foreground! flex items-center"
                    href={schemaHref(
                      'meta-schemas',
                      schema.meta_schema,
                      schema.meta_schema_version,
                    )}
                  >
                    <IconLink className="text-foreground/40 dark:text-dark-foreground/40 mr-0.5" />
                    <span className="text-foreground/40 dark:text-dark-foreground/40">
                      {/* Meta schema path */}
                      {schema?.meta_schema?.split('/').slice(0, -1).join('/')}/
                    </span>
                    {/* Meta schema name */}
                    {schema?.meta_schema?.split('/').pop()}
                    {YAML_POSTFIX}
                  </Link>
                </dd>
                <dt className={dataListTermStyle}>Meta Schema Version:</dt>
                <dd>{schema?.meta_schema_version}</dd>
              </>
            ) : isMainSource ? (
              <></>
            ) : (
              <>
                <dt className={dataListTermStyle}>Meta Schema:</dt>
                <dd>
                  <EmptyData />
                </dd>
              </>
            )}
            <dt className={dataListTermStyle}>Engine:</dt>
            <dd>
              <DefaultOrOverride
                defaultValue={systemDefaults?.default_engine}
                value={schema?.engine}
              />
            </dd>
            <dt className={dataListTermStyle}>TTL Days:</dt>
            <dd>
              <DefaultOrOverride
                defaultValue={ttlDaysText(systemDefaults?.default_ttl_days)}
                value={ttlDaysText(schema?.ttl_days)}
              />
            </dd>
          </dl>
        </SimpleCollapse>
      )}

      {hasOrigin && (
        <SimpleCollapse
          classNames={{
            container: 'px-0',
            title: formCollapseTitleStyle,
          }}
          title="Origin"
          defaultOpen={true}
        >
          {isFetcherOrigin ? (
            <div className="flex flex-col gap-2">
              <dl className={pairedListStyle}>
                <dt className={dataListTermStyle}>Source Type:</dt>
                <dd>
                  {fetcher?.source_type ? fetcher?.source_type : <EmptyData />}
                </dd>
                <dt className={dataListTermStyle}>Topic:</dt>
                <dd>
                  {fetcher?.topic
                    ? FETCHER_TOPIC_LABELS[fetcher.topic]
                    : FETCHER_TOPIC_LABELS.own}
                </dd>
              </dl>
              <p className={cn(dataListTermStyle, 'mt-2')}>Config</p>
              {fetcherConfig ? (
                <AceEditor
                  name="fetcher_config_detail"
                  mode="yaml"
                  height="240px"
                  readOnly
                  value={fetcherConfig}
                />
              ) : (
                <EmptyData />
              )}
            </div>
          ) : when ? (
            <dl className="grid grid-cols-[155px_1fr] gap-x-6 gap-y-1">
              <dt className={dataListTermStyle}>Expression:</dt>
              <dd className="font-mono break-all">{when}</dd>
            </dl>
          ) : isGrouped || match?.negate ? (
            <dl className="grid grid-cols-[155px_1fr] gap-x-6 gap-y-1">
              <dt className={dataListTermStyle}>Conditions:</dt>
              <dd>{match ? <MatchTree match={match} /> : <EmptyData />}</dd>
            </dl>
          ) : (
            <dl className={pairedListStyle}>
              <dt className={dataListTermStyle}>Field:</dt>
              <dd>{match?.field ? match?.field : <EmptyData />}</dd>
              <dt className={dataListTermStyle}>Value:</dt>
              <dd>{match?.value ? match?.value : <EmptyData />}</dd>
            </dl>
          )}
        </SimpleCollapse>
      )}

      {transform && (
        <SimpleCollapse
          classNames={{
            container: 'px-0',
            title: formCollapseTitleStyle,
          }}
          title="Transform"
          defaultOpen={true}
        >
          <dl className={pairedListStyle}>
            <dt className={dataListTermStyle}>Engine:</dt>
            <dd>{transform?.engine ? transform?.engine : <EmptyData />}</dd>
            {/* A path gets a line to itself, half a pane is too narrow for one. */}
            <dt className={cn(dataListTermStyle, '@2xl:col-start-1')}>
              Config File:
            </dt>
            <dd className="@2xl:col-span-3">
              {transform?.config_file ? (
                <BreakablePath path={transform.config_file} />
              ) : (
                <EmptyData />
              )}
            </dd>
            <dt className={dataListTermStyle}>Env:</dt>
            <dd>
              {transform?.env && Object.entries(transform?.env).length > 0 ? (
                Object.entries(transform?.env).map(([key, value]) => (
                  <div key={key}>
                    {key}: {value}
                  </div>
                ))
              ) : (
                <EmptyData />
              )}
            </dd>
            <dt className={dataListTermStyle}>Files:</dt>
            <dd>
              {transform?.files?.join(', ') ? (
                transform?.files?.join(', ')
              ) : (
                <EmptyData />
              )}
            </dd>
          </dl>
        </SimpleCollapse>
      )}
      {hasViews && (
        <SimpleCollapse
          classNames={{
            container: 'px-0',
            title: formCollapseTitleStyle,
          }}
          title="Views"
        >
          <ul className="flex flex-wrap gap-2">
            {views?.map((view) => (
              <li
                key={viewName(view)}
                className={cn(
                  'flex items-center gap-2 grow-0',
                  'bg-foreground/10 dark:bg-dark-foreground/10 rounded-md pl-4 pr-2 py-1',
                )}
              >
                {viewName(view)} <ViewDetailsModal view={view} />
              </li>
            ))}
          </ul>
        </SimpleCollapse>
      )}
    </CustomScrollbar>
  );
};
