import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { createRulePath } from './api';

export type TRuleCreateRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof createRulePath, 'post'>
>;
export type TRuleCreateResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof createRulePath, 'post'>
  >
>;
