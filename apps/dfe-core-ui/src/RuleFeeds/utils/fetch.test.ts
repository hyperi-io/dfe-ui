import { describe, expect, it } from 'vitest';
import { scheduleWords, syncOutcome } from './fetch';

describe('scheduleWords', () => {
  it.each([
    ['24h', 'Every 24 hours'],
    ['1d', 'Every day'],
    ['90 m', 'Every 90 minutes'],
    ['1h30m', 'Every 1 hour 30 minutes'],
    ['nightly', 'Every nightly'],
    ['1.5h', 'Every 1.5h'],
    ['1w2d', 'Every 1w2d'],
  ])('words %s as "%s"', (every, words) => {
    expect(scheduleWords(every)).toBe(words);
  });
});

describe('syncOutcome', () => {
  it.each([
    [{ error: { title: 'Failed', detail: 'no such branch' } }],
    [{ response: { state: 'failed', detail: 'no such branch' } }],
  ])('reads %j as a failure with its reason', (operation) => {
    expect(syncOutcome(operation)).toMatchObject({
      failed: true,
      detail: 'no such branch',
    });
  });
});
