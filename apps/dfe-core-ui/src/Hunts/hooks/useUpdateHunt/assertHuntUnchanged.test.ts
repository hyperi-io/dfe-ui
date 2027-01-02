import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { assertHuntUnchanged, HuntChangedError } from './assertHuntUnchanged';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const RULE = { rule_name: 'dns', fault: '' };
const OPENED = {
  name: 'dns',
  cron: '*/5 * * * *',
  rules: [RULE],
} as THuntDetailResponse;
const check = (now: object) => {
  server.use(
    http.get('/api/v1/hunts/dns', () =>
      HttpResponse.json({ ...OPENED, ...now }),
    ),
  );
  return assertHuntUnchanged(new QueryClient(), OPENED);
};

it.each([
  ['a rule missed its window', { missed_rules: [{ rule_name: 'dns' }] }],
  [
    'a rule was held',
    { rules: [{ ...RULE, held: true, over: 3, fault: 'x' }] },
  ],
  ['the runner stopped it', { auto_disabled_reason: 'too many failures' }],
  ['a rule was retitled', { rules: [{ ...RULE, display_name: 'DNS 2' }] }],
  ['a rule was graded again', { rules: [{ ...RULE, severity: 'high' }] }],
])('lets a save through when %s', async (_, now) => {
  await expect(check(now)).resolves.toBeUndefined();
});

it.each([
  ['its schedule', { cron: '0 * * * *' }],
  ['its rules', { rules: [RULE, { rule_name: 'smb', fault: '' }] }],
])('stops a save over a change to %s', async (_, now) => {
  await expect(check(now)).rejects.toBeInstanceOf(HuntChangedError);
});
