import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { createOrganisationPath } from './api';

export type TOrganisationCreateRequestBody = DfeClientRequestBody<
  DfeClientOperationFor<typeof createOrganisationPath, 'post'>
>;
export type TOrganisationCreateResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof createOrganisationPath, 'post'>
  >
>;
