import { describe, expect, test } from 'vitest';

import {
  MAX_FETCHER_CONFIG_BYTES,
  objectArrayToObject,
  objectToObjectArray,
  parseFetcherConfig,
} from './helpers';

const aliasBomb = (aliases: number) =>
  `base: &base [x]\nrefs:\n${Array.from({ length: aliases }, () => '  - *base').join('\n')}\n`;

describe('customMappingsTransform', () => {
  test('customMappingsEntriesToRecord converts form pairs to API record', () => {
    expect(
      objectArrayToObject([
        { key: 'EventID', value: 'event_id' },
        { key: 'UserName', value: 'user_name' },
      ]),
    ).toEqual({
      EventID: 'event_id',
      UserName: 'user_name',
    });
  });

  test('customMappingsEntriesToRecord keeps a __proto__ key as a key', () => {
    const record = objectArrayToObject([{ key: '__proto__', value: 'x' }]);
    expect(Object.entries(record ?? {})).toEqual([['__proto__', 'x']]);
  });

  test('customMappingsEntriesToRecord returns undefined for empty input', () => {
    expect(objectArrayToObject([])).toBeUndefined();
    expect(objectArrayToObject(undefined)).toBeUndefined();
  });

  test('customMappingsRecordToEntries converts API record to form pairs', () => {
    expect(
      objectToObjectArray({
        EventID: 'event_id',
        UserName: 'user_name',
      }),
    ).toEqual([
      { key: 'EventID', value: 'event_id' },
      { key: 'UserName', value: 'user_name' },
    ]);
  });

  test('customMappingsRecordToEntries returns undefined for empty input', () => {
    expect(objectToObjectArray({})).toBeUndefined();
    expect(objectToObjectArray(null)).toBeUndefined();
    expect(objectToObjectArray(undefined)).toBeUndefined();
  });
});

describe('parseFetcherConfig', () => {
  const capBytes = MAX_FETCHER_CONFIG_BYTES;

  test.each([
    ['empty text is an empty stanza', '', { ok: true, config: {} }],
    [
      'a real stanza passes',
      'region: us-east-1\ncredentials:\n  key: env:AWS_KEY\n',
      {
        ok: true,
        config: { region: 'us-east-1', credentials: { key: 'env:AWS_KEY' } },
      },
    ],
    [
      'text exactly at the byte cap passes',
      `k: ${'x'.repeat(capBytes - 3)}`,
      { ok: true, config: { k: 'x'.repeat(capBytes - 3) } },
    ],
    [
      'text one byte over the cap fails before parsing',
      `k: ${'x'.repeat(capBytes - 2)}`,
      { ok: false, message: 'Config is larger than 64 KiB' },
    ],
    [
      'a list at the top level fails',
      '- a\n- b\n',
      { ok: false, message: 'Config must be a YAML mapping of keys' },
    ],
  ])('%s', (_, text, expected) => {
    expect(parseFetcherConfig(text)).toEqual(expected);
  });

  test.each([
    ['99 aliases pass the bound of 100', 99, true],
    ['100 aliases fail the bound of 100', 100, false],
  ])('%s', (_, aliases, accepted) => {
    const result = parseFetcherConfig(aliasBomb(aliases));

    if (accepted) {
      expect(result.ok).toBe(true);
      return;
    }
    expect(result).toEqual({
      ok: false,
      message: 'Excessive alias count indicates a resource exhaustion attack',
    });
  });

  test('10K-deep nesting returns ok false and does not throw', () => {
    const deep = `a: ${'['.repeat(10_000)}${']'.repeat(10_000)}`;

    expect(() => parseFetcherConfig(deep)).not.toThrow();
    expect(parseFetcherConfig(deep).ok).toBe(false);
  });
});
