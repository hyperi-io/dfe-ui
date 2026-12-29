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

  it('adds what the items show to the known label values', () => {
    expect(
      labelValues({ level: ['low'] }, [
        { labels: { level: 'high', product: 'windows' } },
        { labels: { level: 'low' } },
      ]),
    ).toEqual({ level: ['low', 'high'], product: ['windows'] });
  });
});
