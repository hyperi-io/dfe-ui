import { components } from '@repo/dfe-engine-types';

export type TIngestListener = components['schemas']['IngestListenerResponse'];
export type TIngestListenerName = TIngestListener['name'];

/** An ingest credential that covers a listener. */
export type TListenerCredential = components['schemas']['ListenerCredential'];

/** The two writes of a listener: close makes it need a token, open lets it go without. */
export type TListenerChange = 'open' | 'close';

/** What changing a listener did to the running apps. */
export type TChangedListener = Pick<
  components['schemas']['IngestListenerWriteResponse'],
  'apps_sync_error' | 'restart_required' | 'receiver_in_step'
>;
