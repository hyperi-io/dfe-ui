import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { bulkActionSourcesPath } from './api';

export type TBulkActionSourcesRequestBody = DfeClientRequestBody<
  DfeClientOperationFor<typeof bulkActionSourcesPath, 'post'>
>;
export type TBulkActionSourcesResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof bulkActionSourcesPath, 'post'>
  >
>;
