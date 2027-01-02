import { describe, expect, it } from 'vitest';
import { nextChoice, type Choice, type Overrule } from './choice';
import { roundedLimit } from './words';

const HELD: Choice = {
  off: false,
  sources: { wef: { acme: { limit: 5, stop: false } } },
};

describe('nextChoice', () => {
  it.each<[string, Choice | null, Overrule, object | null]>([
    [
      'keeps the limit of a stopped org',
      HELD,
      { kind: 'stop', source: 'wef', org: 'acme' },
      { wef: { acme: { limit: 5, stop: true } } },
    ],
    [
      'keeps the other orgs',
      HELD,
      { kind: 'allow', source: 'wef', org: 'beta' },
      {
        wef: {
          acme: { limit: 5, stop: false },
          beta: { limit: 9, stop: false },
        },
      },
    ],
    [
      'stops a source named like an object member',
      null,
      { kind: 'stop', source: 'constructor', org: 'acme' },
      { constructor: { acme: { stop: true } } },
    ],
    [
      'is nothing once the last override goes',
      HELD,
      { kind: 'clear', source: 'wef', org: 'acme' },
      null,
    ],
    [
      'is nothing once an off rule is back on',
      { off: true },
      { kind: 'on' },
      null,
    ],
  ])('%s', (_, choice, action, sources) => {
    const next = nextChoice(choice, action, 9) as Choice | null;
    expect(next?.sources ?? null).toEqual(sources);
  });
});

describe('roundedLimit', () => {
  it.each([
    [7, 7],
    [101, 110],
    [4210, 4300],
    [4200, 4200],
  ])('rounds %s up to %s', (matches, limit) => {
    expect(roundedLimit(matches)).toBe(limit);
  });
});
