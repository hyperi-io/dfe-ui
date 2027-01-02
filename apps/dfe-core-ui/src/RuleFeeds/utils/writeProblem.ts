import {
  ApiError,
  getApiErrorFieldMessages,
  getApiErrorResponseBody,
} from '@/core/config/api/client';

/** True where somebody else changed, created or removed it since it was read. */
export const isStale = (error: unknown) =>
  error instanceof ApiError && error.status === 412;

/** Why the engine rejected a write, in plain words. */
export const writeProblem = (error: Error): string => {
  const code = getApiErrorResponseBody(error)?.code;
  if (isStale(error)) return 'Somebody else changed this first.';
  if (code === 'deploy_repo_busy') {
    return 'The engine is busy writing another change. Try again.';
  }
  if (code === 'name_taken') {
    return 'A change to this is already there, or is waiting for review.';
  }
  if (error instanceof ApiError && error.status === 403) {
    return `Your role doesn't allow this. ${error.message}`;
  }
  return [error.message, ...getApiErrorFieldMessages(error)].join(' ');
};
