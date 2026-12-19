import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchReservedSourceNamesPath } from './api';

export type TReservedSourceNamesResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchReservedSourceNamesPath, 'get'>
>;
