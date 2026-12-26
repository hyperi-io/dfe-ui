import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { createAlertPath } from './api';

/** `url_scheme` is read-only: the engine derives it from the URL. */
export type TAlertCreateRequest = Omit<
  DfeClientRequestBody<DfeClientOperationFor<typeof createAlertPath, 'post'>>,
  'url_scheme'
>;

/** Carries the review fields when the link to the hunt waits for review. */
export type TAlertCreateResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof createAlertPath, 'post'>
  >
>;
