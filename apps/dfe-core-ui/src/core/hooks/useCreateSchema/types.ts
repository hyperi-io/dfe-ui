import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { createSchemaPath } from './api';

export type TCreateSchemaRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof createSchemaPath, 'post'>
> & {
  schema_type?: 'meta' | 'common_header' | 'hunts';
};
export type TCreateSchemaRequestColumn =
  TCreateSchemaRequest['versions'][number]['columns'][number];

export type TCreateSchemaResponse = DfeClientReviewableBody<
  DfeClientSuccessResponseBody<
    DfeClientOperationFor<typeof createSchemaPath, 'post'>
  >
>;
