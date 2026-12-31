import { NotificationCard } from '@/core/components/NotificationCard';
import { TBulkActionSourcesRequestBody } from '@/core/hooks/useBulkActionSources/types';
import { TApplyDefaultsResponse } from '@/Platform/hooks/system/useApplyDefaults/types';
import { useFetchInfiniteDefaultsDriftSources } from '@/Platform/hooks/system/useFetchInifniteDefaultDriftSources';
import { Button, Input, Spin, Steps, StepsProps } from 'antd';
import { uniqBy } from 'lodash';
import { useEffect, useState } from 'react';
import { BuildDeployTab } from './BuildDeployTab';
import { ConfigDriftTab } from './ConfigDriftTab';
import { LiveApplyResult, TLiveApply } from './LiveApplyResult';

type CurrentStep = 'config-drift' | 'build-deploy';

const steps: StepsProps['items'] = [
  {
    key: 'config-drift',
    title: 'Identify & Apply',
  },
  {
    key: 'build-deploy',
    title: 'Deploy',
  },
];

const formatNotificationCardTitleAndDescription = (step: CurrentStep) => {
  switch (step) {
    case 'build-deploy':
      return {
        title: 'Source Configs Updated',
        description:
          'The following sources have been updated. Please select which sources you would like to deploy.',
      };
    case 'config-drift':
    default:
      return {
        title: 'Config Drift Identified',
        description:
          'Apply pins the defaults on each selected source, so later default changes stop moving it. A deployed version is not rewritten: the values land on a new version, and the table takes them when you deploy it. A source whose deployed version already carries the values is altered at once, unless the change waits for review.',
      };
  }
};

const appliedDefaultsMessage = (
  updated: TApplyDefaultsResponse['updated'],
  unchanged: TApplyDefaultsResponse['unchanged'],
) => {
  return `Applied ${updated.length} defaults and ${unchanged.length} unchanged`;
};

export const IdentifyConfigDriftTabs = ({
  onSuccess,
  onPendingDeployCountChange,
}: {
  onSuccess?: () => void;
  onPendingDeployCountChange?: (count: number) => void;
}) => {
  const [currentStep, setCurrentStep] = useState<CurrentStep>('config-drift');
  const [appliedSources, setAppliedSources] = useState<
    TBulkActionSourcesRequestBody['sources']
  >([]);
  const [unchangedSources, setUnchangedSources] = useState<
    TBulkActionSourcesRequestBody['sources']
  >([]);

  // Latest result per source, so a second Apply replaces what the first reported.
  const [liveResults, setLiveResults] = useState<TLiveApply[]>([]);

  const [appliedSuccessMessage, setAppliedSuccessMessage] =
    useState<string>('');
  const [search, setSearch] = useState('');

  const buildDeployUnlocked = appliedSources.length > 0;

  useEffect(() => {
    onPendingDeployCountChange?.(appliedSources.length);
  }, [appliedSources.length, onPendingDeployCountChange]);

  const handleConfigDriftSuccess = (sources: TApplyDefaultsResponse) => {
    // A source applied again replaces what the earlier Apply reported for it.
    const changed = new Set([
      ...sources.updated.map((entry) => entry.source),
      ...(sources.awaiting_review ?? []),
    ]);
    const nextAppliedSources = [
      ...appliedSources.filter((entry) => !changed.has(entry.source)),
      ...sources.updated,
    ];
    // One found unchanged keeps its place while its new version waits for a deploy.
    const elsewhere = new Set([
      ...changed,
      ...nextAppliedSources.map((entry) => entry.source),
    ]);
    const nextUnchangedSources = uniqBy(
      [...sources.unchanged, ...unchangedSources],
      'source',
    ).filter((entry) => !elsewhere.has(entry.source));

    setAppliedSources(nextAppliedSources);
    setUnchangedSources(nextUnchangedSources);
    const reported = new Set(sources.live.map((entry) => entry.source));
    setLiveResults((previous) => [
      ...previous.filter((entry) => !reported.has(entry.source)),
      ...sources.live,
    ]);
    const message = appliedDefaultsMessage(
      nextAppliedSources,
      nextUnchangedSources,
    );
    // With every source held nothing was applied, so no count is claimed.
    const applied = nextAppliedSources.length + nextUnchangedSources.length;
    setAppliedSuccessMessage(
      applied === 0 && sources.awaiting_review?.length ? '' : message,
    );
    if (nextAppliedSources.length >= 1) {
      setCurrentStep('build-deploy');
    }
  };

  const handleStepChange = (stepIndex: number) => {
    const nextStep = steps[stepIndex]?.key;
    if (nextStep === 'build-deploy' && !buildDeployUnlocked) {
      return;
    }
    if (nextStep === 'config-drift' || nextStep === 'build-deploy') {
      setCurrentStep(nextStep);
    }
  };

  const {
    data: { items: defaultsDriftSources } = {},
    isLoading,
    error,
    loadMoreRef,
    isFetchingNextPage,
    isPlaceholderData,
    refetch,
  } = useFetchInfiniteDefaultsDriftSources({ search });

  const hasDriftSources = (defaultsDriftSources?.length ?? 0) > 0;
  const renderNotFound =
    !isLoading &&
    !isPlaceholderData &&
    !error &&
    defaultsDriftSources != null &&
    !hasDriftSources &&
    !search &&
    appliedSources.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <Input.Search
        className="ml-auto w-60"
        placeholder="Search sources"
        aria-label="Search sources"
        allowClear
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {error && (
        <div className="flex flex-col items-start gap-2">
          <NotificationCard type="error" title={error.message} />
          <Button onClick={() => void refetch()}>Try again</Button>
        </div>
      )}
      {isLoading && (
        <>
          <Spin /> <p className="sr-only">Loading defaults drift sources</p>
        </>
      )}
      {renderNotFound && (
        <NotificationCard title="No sources with config drift found in your environment." />
      )}
      {!isLoading &&
        (hasDriftSources ||
          appliedSources.length > 0 ||
          (search && !error)) && (
          <div className="flex flex-col gap-4">
            <NotificationCard
              title={
                formatNotificationCardTitleAndDescription(currentStep).title
              }
              description={
                formatNotificationCardTitleAndDescription(currentStep)
                  .description
              }
            />
            <Steps
              size="small"
              current={steps.findIndex((step) => step.key === currentStep)}
              onChange={handleStepChange}
              items={steps.map((step) =>
                step.key === 'build-deploy'
                  ? { ...step, disabled: !buildDeployUnlocked }
                  : step,
              )}
            />

            {appliedSuccessMessage && (
              <NotificationCard title={appliedSuccessMessage} type="success" />
            )}
            {liveResults.length > 0 && <LiveApplyResult live={liveResults} />}
            {/* Hidden, not unmounted, so it keeps its selection and the paging observer. */}
            <div hidden={currentStep !== 'config-drift'}>
              <ConfigDriftTab
                onSuccess={handleConfigDriftSuccess}
                defaultsDriftSources={defaultsDriftSources ?? []}
                loadMoreRef={loadMoreRef}
                isFetchingNextPage={isFetchingNextPage}
                loading={isPlaceholderData}
                stale={Boolean(error)}
              />
            </div>
            {currentStep === 'build-deploy' && (
              <BuildDeployTab
                appliedSources={appliedSources}
                onAccepted={(names) =>
                  setAppliedSources((applied) =>
                    applied.filter((entry) => !names.includes(entry.source)),
                  )
                }
                onSuccess={onSuccess}
              />
            )}
          </div>
        )}
    </div>
  );
};
