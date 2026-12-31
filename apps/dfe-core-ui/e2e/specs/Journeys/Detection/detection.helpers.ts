import { APIRequestContext, expect } from '@playwright/test';

import { ENGINE_API_URL } from '@e2e/config/e2e.client';
import { ownedBy } from '@e2e/config/ownership';

/** A thin engine API client for the under-the-hood assertions. */
export const engineClient = (request: APIRequestContext, token: string) => {
  const headers = { Authorization: `Bearer ${token}` };
  const url = (path: string) => `${ENGINE_API_URL}/api/v1${path}`;
  return {
    get: (path: string) => request.get(url(path), { headers }),
    post: (path: string, data?: unknown) =>
      request.post(url(path), { headers, data }),
    put: (path: string, data?: unknown) =>
      request.put(url(path), { headers, data }),
    del: (path: string) => request.delete(url(path), { headers }),
  };
};

/** The primary organisation, which a hunt can always name as its customer. */
export const apiPrimaryOrganisation = async (
  api: ReturnType<typeof engineClient>,
): Promise<{ name: string; display_name: string }> => {
  const res = await api.get('/system/organisation');
  expect(res.ok(), await res.text()).toBeTruthy();
  const primary = await res.json();
  expect(primary.name, 'no organisation is named as yours').toBeTruthy();
  return primary;
};

/** Create the rule through the API, to be deleted with *owned*, and return its name. */
export const apiCreateRule = async (
  owned: ReturnType<typeof ownedBy>,
  name: string,
  extra: Record<string, unknown> = {},
) => {
  await owned.create('/api/v1/rules', `/api/v1/rules/${name}`, {
    name,
    display_name: name,
    severity: 'medium',
    user_sql: "SELECT * FROM dfe.main WHERE _source = 'jdet-src'",
    estimate_cost: false,
    ...extra,
  });
  return name;
};

/** The shared-table source the journeys route their events and rules through. */
export const JDET_SOURCE = 'jdet-src';

/** Create the journey source when it is missing, and report whether this call made it. */
export const ensureSource = async (api: ReturnType<typeof engineClient>) => {
  if ((await api.get(`/sources/${JDET_SOURCE}`)).ok()) return false;
  const res = await api.post('/sources', {
    source: JDET_SOURCE,
    display_name: 'JDET source',
    match: { field: 'jdet_kind', operator: 'equals', value: 'jdet' },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return true;
};

export const dropSource = (api: ReturnType<typeof engineClient>) =>
  api.del(`/sources/${JDET_SOURCE}`);
