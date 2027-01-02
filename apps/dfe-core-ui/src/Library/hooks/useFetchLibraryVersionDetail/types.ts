import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';

export type TLibraryVersionDetail = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof API_CONFIG.library.version, 'get'>
>;
