import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { TSourceUpdateRequestBody } from '@/Sources/hooks/useUpdateSource/types';
import { describe, expect, test } from 'vitest';
import { keepStoredFields } from './keepStoredFields';

const PINNED = {
  meta_schema: 'model/ocsf',
  engine: 'ReplacingMergeTree(seen)',
  derived_schema: 'derived/slim',
  derived_schema_version: '1.0.0',
  additional_fields: ['extra'],
};

const kept = (sent: object | undefined, stored: object | null) =>
  keepStoredFields(
    { source: 'syslog', schema: sent } as TSourceUpdateRequestBody,
    { version: { schema: stored } } as TSourceVersionDetail,
  ).schema;

describe('keepStoredFields', () => {
  test.each([
    ['the same meta schema', { meta_schema: 'model/ocsf' }, PINNED, PINNED],
    [
      'another meta schema drops what was picked from the first',
      { meta_schema: 'model/ecs' },
      PINNED,
      { meta_schema: 'model/ecs', engine: 'ReplacingMergeTree(seen)' },
    ],
    [
      'a cleared engine',
      { meta_schema: 'model/ocsf', engine: '' },
      PINNED,
      { ...PINNED, engine: '' },
    ],
    ['the shared table chosen over an own one', undefined, PINNED, undefined],
    ['a shared source', undefined, { ttl_days: 7 }, { ttl_days: 7 }],
    ['nothing stored', { meta_schema: 'a/b' }, null, { meta_schema: 'a/b' }],
  ])('%s', (_, sent, stored, expected) => {
    expect(kept(sent, stored)).toEqual(expected);
  });
});
