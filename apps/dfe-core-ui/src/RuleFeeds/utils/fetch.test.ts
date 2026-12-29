import { describe, expect, it } from 'vitest';
import { scheduleWords } from './fetch';

describe('scheduleWords', () => {
  it.each([
    ['24h', 'Every 24 hours'],
    ['1d', 'Every day'],
    ['90 m', 'Every 90 minutes'],
    ['1h30m', 'Every 1 hour 30 minutes'],
    ['nightly', 'Every nightly'],
  ])('words %s as "%s"', (every, words) => {
    expect(scheduleWords(every)).toBe(words);
  });
});
