import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchRuleExecutionsPath } from './api';

export type TRuleExecutionsResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchRuleExecutionsPath, 'get'>
>;

export type TRuleExecutionItem = TRuleExecutionsResponse['items'][number];
