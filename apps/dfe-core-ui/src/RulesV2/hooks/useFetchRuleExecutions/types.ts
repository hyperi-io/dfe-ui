import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchRuleExecutionsPath } from './api';

export type TRuleExecutions = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchRuleExecutionsPath, 'get'>
>;
