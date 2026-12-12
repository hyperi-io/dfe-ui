import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchSchemasPath } from './api';

/** The fields the engine sorts this list by. */
export type SchemaSortBy = components['schemas']['SchemasListOrderField'];

export interface UseFetchInfiniteFilteredSchemasProps {
  search?: string;
  schema_type?: string[];
  sort_by?: SchemaSortBy;
  sort_order?: 'asc' | 'desc';
  page_size?: number;
}

export type TSchemaListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchSchemasPath, 'get'>
>;

export type TSchemaSummary = TSchemaListResponse['items'][number];
