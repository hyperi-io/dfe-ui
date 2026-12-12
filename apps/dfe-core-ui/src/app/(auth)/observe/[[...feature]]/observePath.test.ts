import { describe, expect, it } from 'vitest';

import { observeFeaturePath } from './observePath';

describe('observeFeaturePath', () => {
  it.each([
    [undefined, 'search'],
    [[], 'search'],
    [['search'], 'search'],
    [['search', 'list'], 'search/list'],
    [['hunt-results'], 'hunt-results'],
    [['..', '..', 'api', 'me'], 'api/me'],
    [['.', 'search'], 'search'],
    [['', 'evil.example'], 'evil.example'],
    [['search?embed=0'], 'search%3Fembed%3D0'],
    [['search#x'], 'search%23x'],
    [['a/b'], 'a%2Fb'],
    [['a\\b'], 'a%5Cb'],
    [['a:b'], 'a%3Ab'],
    [['a b'], 'a%20b'],
    [
      ['dashboards', '64b7f0c2e1d3a4b5c6d7e8f9'],
      'dashboards/64b7f0c2e1d3a4b5c6d7e8f9',
    ],
    [['..'], 'search'],
  ])('%j opens %s', (segments, expected) => {
    expect(observeFeaturePath(segments)).toBe(expected);
  });
});
