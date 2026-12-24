import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { updateRulePath } from './api';

export type TRuleUpdateRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof updateRulePath, 'put'>
>;

export type TRuleUpdateResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof updateRulePath, 'put'>
  >
>;
