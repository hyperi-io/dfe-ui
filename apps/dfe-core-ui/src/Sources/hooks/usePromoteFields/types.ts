import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { promoteFieldsPath } from './api';

export type TPromoteFieldRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof promoteFieldsPath, 'post'>
> & {
  dry_run?: boolean;
};
export type TPromoteFieldResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof promoteFieldsPath, 'post'>
  >
>;
