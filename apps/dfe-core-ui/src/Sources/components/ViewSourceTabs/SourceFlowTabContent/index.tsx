'use client';

import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { SectionCard } from '@/core/components/SectionCard';
import { useFetchSourceFlow } from '@/core/hooks/sources/useFetchSourceFlow';
import { useFetchSourceLag } from '@/core/hooks/sources/useFetchSourceLag';
import { FlowArrow, FlowStage } from '@/Sources/components/FlowStage';
import { useSourceDetailsContext } from '@/Sources/contexts/SourceDetailsContext';
import { Spin } from 'antd';
import { useSearchParams } from 'next/navigation';
import { Fragment } from 'react';
import { MAIN_SOURCE_NAME } from './defaultSource';
import { ExternalConnectionPanel } from './ExternalConnectionPanel';
import { flowStages, LAG_NOT_READ } from './flowStages';

const Heading = ({ title }: { title: string }) => (
  <h2 className="text-foreground-muted dark:text-dark-foreground-muted text-base font-semibold">
    {title}
  </h2>
);

/**
 * Where a source's records come in, what shapes them, and where they land.
 *
 * Read from the engine's flow resolver rather than the source's own fields: the
 * resolver is what the compilers write the deployed config from, so this is the
 * same answer the running stack was configured with.
 */
export const SourceFlowTabContent = ({
  source,
  title = 'Flow',
  description,
}: {
  source: string;
  title?: string;
  description?: string;
}) => {
  const {
    data: flow,
    isLoading,
    refusal,
    error,
  } = useFetchSourceFlow({ source });

  const search = useSearchParams().toString();

  const { isAuthorized: canReadDeployments } = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.deployment_read,
  });

  const { isMetaSchemaDefined, isDeployed, sourceDetail } =
    useSourceDetailsContext();

  // Only the customer's own transform has a consumer group of theirs to read.
  const isExternalTransform = !!flow?.transform && flow.transform.app == null;
  const { data: lag, isError: lagUnread } = useFetchSourceLag({
    source,
    queryEnabled: isExternalTransform,
  });

  if (isLoading) {
    return (
      <SectionCard title={<Heading title={title} />} description={description}>
        <Spin size="small" />
      </SectionCard>
    );
  }

  // The engine's own words: it names the stage that refused and why, and the
  // console has nothing more accurate to say than that.
  if (refusal) {
    return (
      <SectionCard title={<Heading title={title} />} description={description}>
        <NotificationCard
          type="warning"
          title="This flow cannot run as configured"
          description={refusal}
        />
      </SectionCard>
    );
  }

  if (error || !flow) {
    return (
      <SectionCard title={<Heading title={title} />} description={description}>
        <NotificationCard
          type="info"
          variant="subtle"
          title="The flow is not readable"
          description={error?.message}
        />
      </SectionCard>
    );
  }

  const { stages: rawStages, arrows } = flowStages(
    flow,
    lagUnread ? LAG_NOT_READ : lag,
    search,
  );

  // Without a Processing tab there is no transform yet, and nowhere to link to.
  const hasProcessingTab =
    source !== MAIN_SOURCE_NAME && isMetaSchemaDefined && isDeployed;
  const shownStages = hasProcessingTab
    ? rawStages
    : rawStages.filter((stage) => stage.stage !== 'Transform');
  const stages =
    hasProcessingTab && canReadDeployments
      ? shownStages
      : shownStages.map((stage) => ({ ...stage, href: undefined }));

  // With Transform hidden the one arrow left runs to the loader, so it takes that label.
  const shownArrows = hasProcessingTab ? arrows : arrows.slice(1);

  const connection = sourceDetail?.connection;

  return (
    <>
      <SectionCard title={<Heading title={title} />} description={description}>
        {/* A container query, not a viewport one: this card sits beside the
          source tree, so the width that decides between a row and a column is
          the card's own and never the window's. */}
        <div className="@container">
          <div
            data-testid="source-flow"
            className="flex flex-col gap-2 @2xl:flex-row @2xl:items-stretch"
          >
            {stages.map((stage, index) => (
              <Fragment key={stage.stage}>
                {index > 0 && <FlowArrow label={shownArrows[index - 1]} />}
                <FlowStage {...stage} />
              </Fragment>
            ))}
          </div>
        </div>
      </SectionCard>
      {connection && <ExternalConnectionPanel connection={connection} />}
    </>
  );
};
