import { AwaitingReviewNote } from '@/core/components/AwaitingReview';
import { NotificationCard } from '@/core/components/NotificationCard';
import { ChangedObjects } from '@/Packs/components/PlanReport';
import { useOutcomes } from '@/Packs/hooks/write';
import type { PackChange } from '@/Packs/utils/pack';
import { Button } from 'antd';

const LISTS = [
  ['sources_pending', 'Tables still to be created for'],
  ['sources_removing', 'Apps and Search entries still to be taken down for'],
  ['topics_left', 'Kafka topics that stay'],
] as const;

const Words = ({ response }: { response: PackChange }) => (
  <>
    {response.review_required && (
      <AwaitingReviewNote
        detail="The change is saved for review. The pack stays as it was until a reviewer accepts it."
        review={response}
      />
    )}
    {response.warnings?.map((warning) => (
      <p key={warning} className="m-0">
        {warning}
      </p>
    ))}
    {response.changed && (
      <ChangedObjects
        done={!response.review_required}
        objects={(response.objects ?? []).filter(
          ({ action }) => action !== 'unchanged',
        )}
      />
    )}
    {LISTS.map(([key, words]) => {
      const names = response[key];
      return (
        !!names?.length && (
          <p key={key} className="m-0 wrap-anywhere">
            {words}: {names.join(', ')}
          </p>
        )
      );
    })}
  </>
);

const NoAnswer = ({ error }: { error: Error }) => (
  <>
    <p className="m-0">
      {/* A TypeError is fetch's own, and its words are the browser's. */}
      {error instanceof TypeError
        ? 'The DFE engine did not answer'
        : error.message}
    </p>
    <p className="m-0">
      The change may still have been made. Look at what the pack says now before
      you try again.
    </p>
  </>
);

/** What the writes answered, for one pack or all of them, until closed. */
export const Outcomes = ({ pack }: { pack?: string }) => {
  const { outcomes, close } = useOutcomes();

  return (
    <div role="status" className="flex flex-col gap-3 empty:hidden">
      {outcomes
        .filter((one) => !one.closed && (!pack || one.pack === pack))
        .map(({ at, title, response }) => {
          const failed = response instanceof Error;
          const isWarning =
            failed || response.review_required || response.warnings?.length;
          return (
            <NotificationCard
              key={at}
              type={isWarning ? 'warning' : 'success'}
              title={title}
              description={
                failed ? (
                  <NoAnswer error={response} />
                ) : (
                  <Words response={response} />
                )
              }
              classNames={{ action: 'self-start' }}
              action={
                <Button size="small" onClick={() => close(at)}>
                  Close
                </Button>
              }
            />
          );
        })}
    </div>
  );
};
