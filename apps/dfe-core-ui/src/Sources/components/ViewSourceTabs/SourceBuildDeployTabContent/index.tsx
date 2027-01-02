import {
  AwaitingReviewNote,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { FormNotification } from '@/core/components/FormNotification';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { cn } from '@/core/utils/style';
import { DeploySourceDrawer } from '@/Sources/components/DeploySourceDrawer';
import { ViewDeployedSourceDrawer } from '@/Sources/components/ViewDeployedSourceDrawer';
import { useBuildSource } from '@/Sources/hooks/useBuildSource';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { IconPlayerPlay } from '@repo/dfe-icons';
import { Button, Tabs } from 'antd';
import { useEffect } from 'react';
import { GeneratedDdlTabContent } from './GeneratedDdlTabContent';
import { GeneratedViewsTabContent } from './GeneratedViewsTabContent';

export const SourceBuildDeployTabContent = ({
  source_name,
  source_version,
  build_result: buildResult,
  deploy_result: deployResult,
  stale = false,
  onSuccess,
  className,
}: {
  source_name: string;
  source_version: string;
  build_result: TSourceVersionDetail['version']['source_build'];
  deploy_result: TSourceVersionDetail['version']['source_deployment'];
  /** The last read failed, so what is built and deployed may be out of date. */
  stale?: boolean;
  onSuccess?: {
    onDeploySuccess?: () => void;
  };
  className?: string;
}) => {
  const {
    mutate: buildSourceMutation,
    isPending: isPendingBuildSource,
    error: errorBuildSource,
    reset: resetBuildSource,
  } = useBuildSource();

  useEffect(() => {
    resetBuildSource();
  }, [source_name, source_version, resetBuildSource]);

  const held =
    deployResult && awaitsReview(deployResult) ? deployResult : undefined;
  // A rejected deploy keeps what the one before it applied.
  const deployed = !!deployResult?.applied && !deployResult.refused;
  const failed = !!deployResult && !deployed && !held;
  const buildErrors = buildResult?.validation_errors ?? [];

  const buildButton = (restricted: boolean) => (
    <Button
      type="primary"
      disabled={restricted || stale}
      loading={isPendingBuildSource}
      onClick={() => buildSourceMutation({ source_name, source_version })}
    >
      Build <IconPlayerPlay />
    </Button>
  );

  return (
    <div className={cn('pr-4 flex flex-col gap-4', className)}>
      {!buildResult && (
        <NotificationCard
          title="Build Source"
          type="action"
          description={
            <div className="flex flex-col gap-1">
              <p>Build source to see DDL preview</p>

              {errorBuildSource && (
                <FormNotification
                  text={errorBuildSource.message}
                  type="error"
                />
              )}
            </div>
          }
          action={
            <RbacProtected action={RbacProtected.rbacActions.source_deploy}>
              <RbacProtected.Unrestricted>
                {buildButton(false)}
              </RbacProtected.Unrestricted>
              <RbacProtected.Restricted
                tooltip={{ show: true, placement: 'bottom' }}
              >
                {buildButton(true)}
              </RbacProtected.Restricted>
            </RbacProtected>
          }
        />
      )}

      {buildErrors.length > 0 && (
        <NotificationCard
          title="The build has validation errors"
          description={buildErrors.map((error) => (
            <p key={error}>{error}</p>
          ))}
          type="error"
        />
      )}

      {(buildResult || deployResult) && (
        <NotificationCard
          title={
            held
              ? reviewTitle(source_name)
              : deployed
                ? 'View Deployed Source'
                : failed
                  ? 'Deploy did not apply'
                  : 'Deploy Source'
          }
          type="action"
          description={
            held ? (
              <AwaitingReviewNote
                detail={REVIEW_DETAIL.sourceDeploy}
                review={held}
              />
            ) : (
              <p>
                {deployed ? (
                  'View generated DDL and views of deployed source'
                ) : failed ? (
                  'The last deploy did not apply. View the deployment for the reason, or deploy again.'
                ) : (
                  <span>
                    Deploy{' '}
                    <span className="font-semibold">
                      {source_name}@{source_version}
                    </span>{' '}
                    to Clickhouse table
                  </span>
                )}
              </p>
            )
          }
          action={
            <>
              <DeploySourceDrawer
                // The drawer holds one version's plan and deploy answer.
                key={`${source_name}@${source_version}`}
                classNames={{
                  button: deployed || held ? 'hidden' : undefined,
                }}
                source_name={source_name}
                version={source_version}
                disabled={stale}
                onSuccess={onSuccess}
              />
              {deployResult && (
                <ViewDeployedSourceDrawer
                  source_name={source_name}
                  version={source_version}
                  deploy_result={deployResult}
                />
              )}
            </>
          }
        />
      )}

      {buildResult && (
        <Tabs
          classNames={{
            item: 'm-0 p-0 pb-2 mr-4',
            indicator: 'bg-tertiary/40',
          }}
          items={[
            {
              key: 'generated-ddl',
              label: 'Generated DDL',
              children: (
                <GeneratedDdlTabContent
                  source_name={source_name}
                  source_version={source_version}
                  create_table={buildResult.ddl?.create_table}
                />
              ),
            },
            {
              key: 'generated-views',
              label: 'Generated Views',
              children: (
                <GeneratedViewsTabContent
                  source_name={source_name}
                  source_version={source_version}
                  views={buildResult.ddl?.views}
                />
              ),
            },
          ]}
        />
      )}
    </div>
  );
};
