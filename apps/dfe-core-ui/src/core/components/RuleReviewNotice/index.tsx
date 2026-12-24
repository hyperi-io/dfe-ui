import { announceAwaitingReview } from '@/core/components/AwaitingReview';
import type { ReviewFields } from '@/core/config/api/client.types';
import type { NotificationInstance } from 'antd/es/notification/interface';
import type { ReactNode } from 'react';

const IN_USE = 'The rule in use stays as it was until a reviewer accepts it.';

/** What a held write of each kind leaves behind. */
export const RULE_REVIEW_DETAIL = {
  create:
    'It is saved but not in Rules yet. It appears there once a reviewer accepts it.',
  update: `The change is saved for review. ${IN_USE}`,
  delete: `The delete is saved for review. ${IN_USE}`,
} as const;

export const ruleReviewTitle = (rule: {
  name: string;
  display_name?: string | null;
}) => `${rule.display_name || rule.name} is waiting for review`;

export const announceRuleAwaitingReview = (
  api: NotificationInstance,
  write: keyof typeof RULE_REVIEW_DETAIL,
  {
    rule,
    review,
    children,
  }: {
    rule: { name: string; display_name?: string | null };
    review: ReviewFields;
    children?: ReactNode;
  },
) =>
  announceAwaitingReview(api, ruleReviewTitle(rule), {
    detail: RULE_REVIEW_DETAIL[write],
    review,
    children,
  });
