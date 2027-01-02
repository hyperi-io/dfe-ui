import {
  clickhouse,
  qualifiedTable,
  tableColumns,
} from '@e2e/config/engineApi.helpers';
import { callAsJourneyUser } from '@e2e/config/journey.helpers';
import { ownedBy } from '@e2e/config/ownership';

/** The Elastic Agent envelope a beats source routes on. */
export const envelope = (dataset: string, message: string, run: string) => ({
  '@timestamp': new Date().toISOString(),
  agent: {
    id: 'journey',
    name: 'journey-agent',
    type: 'filebeat',
    version: '8.0.0',
  },
  data_stream: { dataset, namespace: 'ep', type: 'logs' },
  event: { dataset },
  input: { type: 'tcp' },
  message,
  tags: ['forwarded', `journey_run:${run}`],
});

export const sourcePath = (name: string) => `/api/v1/sources/${name}`;

const owned = ownedBy(callAsJourneyUser);

/** Stop before a journey creates a source whose name or table is in use. */
export const claimSource = async (name: string) => {
  if ((await tableColumns(name)).length) {
    throw new Error(
      `ClickHouse already holds a table named ${name}, and this journey drops ` +
        'its table: drop or rename it, then run again.',
    );
  }
  // Last, because a source it owns has its table dropped as well.
  await owned.claim(sourcePath(name));
};

/** Own a claimed source once the console says it created it. */
export const confirmSource = (name: string) => owned.confirm(sourcePath(name));

/** The source and its table, only where this run created them. */
export const dropOwnedSource = async (name: string) => {
  if (!owned.has(sourcePath(name))) return;
  await owned.remove(sourcePath(name));
  await clickhouse(`DROP TABLE IF EXISTS ${await qualifiedTable(name)}`);
};
