import type { ReviewFields } from '@/core/config/api/client.types';
import type { NotificationInstance } from 'antd/es/notification/interface';
import type { ReactNode } from 'react';

/** True when the engine saved the write on a review branch and main is unchanged. */
export const awaitsReview = (response: ReviewFields | undefined): boolean =>
  response?.review_required === true;

const isWebAddress = (url: string | null | undefined): url is string =>
  typeof url === 'string' && /^https?:\/\//i.test(url);

export const AwaitingReviewNote = ({
  detail,
  review,
  children,
}: {
  detail?: string;
  review: ReviewFields;
  children?: ReactNode;
}) => (
  <div className="text-sm text-foreground-muted dark:text-dark-foreground-muted">
    {detail && <p className="m-0">{detail}</p>}
    {isWebAddress(review.pr_url) ? (
      <a href={review.pr_url} target="_blank" rel="noopener noreferrer">
        Open the review request
      </a>
    ) : review.review_branch ? (
      <p className="m-0">Review branch: {review.review_branch}</p>
    ) : (
      <p className="m-0">Ask your DFE administrator to review it.</p>
    )}
    {children}
  </div>
);

/** What a held write of each kind leaves behind. */
export const REVIEW_DETAIL = {
  huntCreate: 'It appears in Hunts once a reviewer accepts it.',
  huntUpdate:
    'The change is saved for review. The hunt in use stays as it was until a reviewer accepts it.',
  huntEnable:
    'The change is saved for review. The hunt stays stopped until a reviewer accepts it.',
  huntDisable:
    'The change is saved for review. The hunt keeps running until a reviewer accepts it.',
  huntDelete:
    'The delete is saved for review. The hunt stays listed until a reviewer accepts it.',
  sourceDeploy:
    'Nothing is applied yet. The engine deploys this version once a reviewer accepts it.',
  catalogueCreate:
    'Saved for review. Not in Sources until a reviewer accepts it.',
  helmVariableDelete:
    'The delete is saved for review. The variable stays set until a reviewer accepts it.',
  artifactDelete:
    'The delete is saved for review. The artefact stays in the Library until a reviewer accepts it.',
  appFileDelete:
    'The delete is saved for review. The app keeps the file until a reviewer accepts it.',
  appFileRelink:
    'The relink is saved for review. The app keeps its files as they were until a reviewer accepts it.',
} as const;

export const reviewTitle = (name: string) => `${name} is waiting for review`;

/** For a new object, which nothing here can tell has since been accepted. */
export const sentForReviewTitle = (name: string) =>
  `${name} was sent for review`;

// The held notices on screen, so they can be closed without the other toasts.
const onScreen = new Map<string, NotificationInstance>();
let announced = 0;

export const closeAwaitingReview = () => {
  onScreen.forEach((api, key) => api.destroy(key));
  onScreen.clear();
};

/**
 * Stays on screen until closed, or until a form opens in a drawer: a held change
 * is still waiting after the toast would have gone. Bottom right, because bottom
 * left covers the sidebar's theme and settings buttons.
 */
export const announceAwaitingReview = (
  api: NotificationInstance,
  title: string,
  {
    detail,
    review,
    children,
  }: {
    detail: string;
    review: ReviewFields;
    children?: ReactNode;
  },
) => {
  announced += 1;
  const key = `awaiting-review-${announced}`;
  onScreen.set(key, api);
  api.info({
    key,
    title,
    description: (
      <AwaitingReviewNote detail={detail} review={review}>
        {children}
      </AwaitingReviewNote>
    ),
    placement: 'bottomRight',
    duration: 0,
    onClose: () => onScreen.delete(key),
  });
};
