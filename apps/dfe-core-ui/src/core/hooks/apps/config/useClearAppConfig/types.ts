import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';

import { clearAppConfigPath } from './api';

export type TClearAppConfigResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof clearAppConfigPath, 'delete'>
>;
