import {
  DfeClientOperationFor,
  DfeClientQueryParam,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';

import { libraryPath } from './api';

export type TLibraryArtifactsResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof libraryPath, 'get'>
>;

/** The lifecycle states the engine filters the library by. */
export type TLibraryArtifactState = DfeClientQueryParam<
  typeof libraryPath,
  'state'
>;

/**
 * Listing filters. `label` is repeatable and ANDed across keys, so the caller
 * passes an array rather than one string.
 */
export type TLibraryArtifactFilters = {
  kind?: string;
  group?: string;
  state?: TLibraryArtifactState;
  label?: string[];
  q?: string;
};
