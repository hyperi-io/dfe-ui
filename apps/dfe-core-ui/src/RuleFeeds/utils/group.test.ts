import { describe, expect, it } from 'vitest';
import { labelValues, picks, toGroup, toValues } from './group';

const base = { feed: 'f', include: [], exclude: [], orgs: ['acme'] };

describe('group form values', () => {
  it.each([
    ['by labels', { ...base, match: { level: ['high'] } }, 'level: high'],
    ['every item', { ...base, match: {} }, 'Every rule'],
    [
      'listed ids alone',
      { ...base, match: null, include: ['a', 'b'] },
      '2 listed by id',
    ],
    [
      'labels with ids in and out',
      {
        ...base,
        match: { product: ['linux', 'macos'] },
        include: ['a'],
        exclude: ['b'],
      },
      'product: linux or macos; 1 listed by id; 1 left out',
    ],
  ])('keeps a group %s through the form', (_, group, words) => {
    expect(toGroup(toValues('g', group))).toEqual(group);
    expect(picks(group)).toBe(words);
  });

  it.each([
    [
      'asks for any of the values two rows of one label give',
      [
        { label: 'product', values: ['windows'] },
        { label: 'level', values: ['high'] },
        { label: 'product', values: ['linux', 'windows'] },
        { label: 'service' },
      ],
      { product: ['windows', 'linux'], level: ['high'] },
    ],
    [
      'takes a label named like an object member',
      [{ label: 'constructor', values: ['x'] }],
      { constructor: ['x'] },
    ],
  ])('%s', (_, rows, match) => {
    expect(
      toGroup({ ...toValues('g', { ...base, match: {} }), labels: rows }).match,
    ).toEqual(match);
  });

  it('adds what the items show to the known label values', () => {
    expect(
      labelValues({ level: ['low'] }, [
        { labels: { level: 'high', product: 'windows' } },
        { labels: { level: 'low' } },
      ]),
    ).toEqual({ level: ['low', 'high'], product: ['windows'] });
  });
});
