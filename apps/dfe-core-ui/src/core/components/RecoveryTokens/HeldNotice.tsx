import { AwaitingReviewNote } from '@/core/components/AwaitingReview';
import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { NotificationCard } from '@/core/components/NotificationCard';
import type { components } from '@repo/dfe-engine-types';
import { IconGitPullRequest } from '@repo/dfe-icons';

/** A new set waiting on the deploy repo's review, during which its tokens do not work. */
export const HeldNotice = ({
  pending,
  replaces,
  onCopy,
}: {
  pending?: components['schemas']['AccountGitPending'] | null;
  /** The set in use still has a token, and keeps working until the review is accepted. */
  replaces: boolean;
  /** Called once the review command takes over the clipboard. */
  onCopy?: () => void;
}) => (
  // Solid under the tint, so it reads on the setup wizard's gradient too.
  // The link colour is picked to reach 4.5:1 on the tint.
  <div className="w-full rounded-md bg-background dark:bg-dark-background [&_a]:text-secondary dark:[&_a]:text-tertiary">
    <NotificationCard
      className="w-full"
      type="warning"
      icon={<IconGitPullRequest />}
      title="The new recovery tokens are waiting for review"
      description={
        <AwaitingReviewNote
          detail={
            replaces
              ? 'Saved for review. The old set keeps working until a reviewer accepts it.'
              : 'Saved for review. These tokens do not work until a reviewer accepts them.'
          }
          review={{
            review_required: true,
            pr_url: pending?.pr_url,
            review_branch: pending?.branch,
          }}
        >
          {!pending?.pr_url && pending?.command && (
            <CopyCodeBlock code={pending.command} onCopy={onCopy} />
          )}
        </AwaitingReviewNote>
      }
    />
  </div>
);
