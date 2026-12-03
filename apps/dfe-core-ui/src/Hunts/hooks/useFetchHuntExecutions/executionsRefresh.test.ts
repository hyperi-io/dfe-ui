import { describe, expect, test } from 'vitest';
import {
  EXECUTIONS_REFRESH_MS,
  executionsRefreshMs,
} from './executionsRefresh';

const minutes = (count: number) => count * 60_000;
const hours = (count: number) => count * minutes(60);
const days = (count: number) => count * hours(24);

describe('.executionsRefreshMs', () => {
  test.each([
    { case: 'no cron', cron: undefined, wait: EXECUTIONS_REFRESH_MS },
    { case: 'an empty cron', cron: '', wait: EXECUTIONS_REFRESH_MS },
    { case: 'an empty list', cron: [], wait: EXECUTIONS_REFRESH_MS },
    {
      case: 'an unreadable cron',
      cron: 'not cron',
      wait: EXECUTIONS_REFRESH_MS,
    },
    {
      case: 'a day that never happens',
      cron: '0 0 31 2 *',
      wait: EXECUTIONS_REFRESH_MS,
    },
    { case: 'every minute', cron: '* * * * *', wait: minutes(1) },
    { case: 'every five minutes', cron: '*/5 * * * *', wait: minutes(5) },
    {
      case: 'a step that does not divide the hour',
      cron: '*/7 * * * *',
      wait: minutes(4),
    },
    { case: 'hourly', cron: '0 * * * *', wait: hours(1) },
    { case: 'hourly via a step', cron: '0 */1 * * *', wait: hours(1) },
    {
      case: 'a step that does not divide the day',
      cron: '0 */7 * * *',
      wait: hours(3),
    },
    { case: 'daily', cron: '0 0 * * *', wait: days(1) },
    { case: 'daily at a named hour', cron: '0 3 * * *', wait: days(1) },
    { case: 'weekly', cron: '0 1 * * MON', wait: days(7) },
    { case: 'sunday as 7', cron: '0 0 * * 7', wait: days(7) },
    {
      case: 'weekdays',
      cron: '0 1 * * MON,TUE,WED,THU,FRI',
      wait: days(1),
    },
    { case: 'the first of the month', cron: '0 0 1 * *', wait: days(28) },
    { case: 'the 31st', cron: '0 0 31 * *', wait: days(31) },
    {
      case: 'the 1st and the 15th',
      cron: '30 4 1,15 * *',
      wait: days(14),
    },
    {
      case: 'the 1st or a Monday',
      cron: '0 0 1 * MON',
      wait: days(1),
    },
    {
      case: 'the tighter of two expressions',
      cron: ['0 * * * *', '30 * * * *'],
      wait: minutes(30),
    },
    {
      case: 'a readable expression beside a bad one',
      cron: ['nope', '*/15 * * * *'],
      wait: minutes(15),
    },
    {
      case: 'a leap day',
      cron: '0 0 29 2 *',
      wait: Date.UTC(2028, 1, 29) - Date.UTC(2024, 1, 29),
    },
  ])('is $wait for $case', ({ cron, wait }) => {
    expect(executionsRefreshMs(cron)).toBe(wait);
  });
});
