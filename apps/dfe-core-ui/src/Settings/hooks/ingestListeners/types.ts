import { components } from '@repo/dfe-engine-types';

export type TIngestListener = components['schemas']['IngestListenerResponse'];
export type TIngestListenerName = TIngestListener['name'];

/** What opening a listener did to the running apps. */
export type TOpenedListener = Pick<
  components['schemas']['IngestListenerWriteResponse'],
  'apps_sync_error' | 'restart_required'
>;
