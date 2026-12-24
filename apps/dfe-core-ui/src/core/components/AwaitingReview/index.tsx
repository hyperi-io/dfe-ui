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

/**
 * Stays on screen until closed: a held change is still waiting after the toast
 * would have gone. Bottom right, because bottom left covers the sidebar's
 * theme and settings buttons.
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
) =>
  api.info({
    title,
    description: (
      <AwaitingReviewNote detail={detail} review={review}>
        {children}
      </AwaitingReviewNote>
    ),
    placement: 'bottomRight',
    duration: 0,
  });
