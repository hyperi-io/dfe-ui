import { NotificationCard } from '@/core/components/NotificationCard';
import { TBulkActionSourcesRequestBody } from '@/core/hooks/useBulkActionSources/types';
import { TApplyDefaultsResponse } from '@/Platform/hooks/system/useApplyDefaults/types';
import { useFetchInfiniteDefaultsDriftSources } from '@/Platform/hooks/system/useFetchInifniteDefaultDriftSources';
import { Input, Spin, Steps, StepsProps } from 'antd';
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
    const latest = [...sources.updated, ...sources.unchanged];
    const again = new Set([
      ...latest.map((entry) => entry.source),
      ...(sources.awaiting_review ?? []),
    ]);
    const kept = (entries: typeof appliedSources) =>
      entries.filter((entry) => !again.has(entry.source));
    const nextAppliedSources = [...kept(appliedSources), ...sources.updated];
    const nextUnchangedSources = [
      ...kept(unchangedSources),
      ...sources.unchanged,
    ];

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
  } = useFetchInfiniteDefaultsDriftSources({ search });

  const hasDriftSources = (defaultsDriftSources?.length ?? 0) > 0;
  const renderNotFound =
    !isLoading &&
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
      {error && <NotificationCard type="error" title={error.message} />}
      {isLoading && (
        <>
          <Spin /> <p className="sr-only">Loading defaults drift sources</p>
        </>
      )}
      {renderNotFound && (
        <NotificationCard title="No sources with config drift found in your environment." />
      )}
      {!isLoading &&
        !error &&
        (hasDriftSources || appliedSources.length > 0 || search) && (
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
              />
            </div>
            {currentStep === 'build-deploy' && (
              <BuildDeployTab
                appliedSources={appliedSources}
                onSuccess={onSuccess}
              />
            )}
          </div>
        )}
    </div>
  );
};
