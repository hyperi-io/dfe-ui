import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { updateOrganisationPath } from './api';

export type TOrganisationUpdateRequestBody = DfeClientRequestBody<
  DfeClientOperationFor<typeof updateOrganisationPath, 'put'>
>;
export type TOrganisationUpdateResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof updateOrganisationPath, 'put'>
  >
>;
