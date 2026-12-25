import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { governanceActionPath } from './api';

export type TCreateGovernanceActionRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof governanceActionPath, 'post'>
>;

export type TCreateGovernanceActionResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof governanceActionPath, 'post'>
  >
>;
