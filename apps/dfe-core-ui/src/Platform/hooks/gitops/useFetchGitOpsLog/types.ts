import {
  DfeClientOperationFor,
  DfeClientQueryParam,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { gitOpsLogPath } from './api';

export type TGitOpsLogResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof gitOpsLogPath, 'get'>
>;

export type TGitOpsLogEntry = TGitOpsLogResponse extends infer R
  ? R extends { entries: (infer E)[] }
    ? E
    : R extends { groups: { latest: infer L }[] }
      ? L
      : never
  : never;

export type TGitOpsLogFlattenedData = {
  entries: TGitOpsLogEntry[];
};

/** The groupings the engine offers for the gitops log. */
export type GitOpsLogGroupBy = DfeClientQueryParam<
  typeof gitOpsLogPath,
  'group_by'
>;

export type UseFetchGitOpsLogProps = {
  limit?: number;
  group_by?: GitOpsLogGroupBy | null;
  applied_revision?: string | null;
};
