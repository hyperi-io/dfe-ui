import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { createHuntPath } from './api';

export type THuntCreateRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof createHuntPath, 'post'>
>;
export type THuntCreateResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof createHuntPath, 'post'>
  >
>;
