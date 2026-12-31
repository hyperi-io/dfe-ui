import { Page, expect } from '@playwright/test';

import { BASE_URL } from './e2e.client';
import { callAsJourneyUser } from './journey.helpers';
import { ownedBy } from './ownership';

/* A spec's own sources, made and removed through the public API. Names stay fixed: a delete leaves the table. */

const owned = ownedBy(callAsJourneyUser);

const sourcePath = (name: string) => `/api/v1/sources/${name}`;

/** Each of these deletes only what this run created. */
export const removeSource = (name: string) => owned.remove(sourcePath(name));

export const removeFixtures = () => owned.removeAll();

export type FixtureSource = {
  name: string;
  transform?: 'vrl' | 'vector' | 'elastic';
  /** Polled by dfe-fetcher from a public registry, not matched by the receiver. */
  fetched?: boolean;
  /** No meta schema and never deployed. */
  bare?: boolean;
};

export const makeSource = async (source: FixtureSource) => {
  const { name, transform, fetched, bare } = source;
  await owned.create('/api/v1/sources', sourcePath(name), {
    source: name,
    display_name: name,
    header: {},
    schema: bare ? {} : { meta_schema: 'meta/syslog' },
    transform: transform && { engine: transform },
    ...(fetched
      ? {
          fetcher: {
            source_type: 'crates_io',
            config: { crates: ['dfe-fetcher'], interval_secs: 3600 },
          },
        }
      : {
          match: {
            field: 'tags.collector.type',
            operator: 'equals',
            value: name,
          },
        }),
  });
  if (!bare) await owned.write('POST', `${sourcePath(name)}/deploy`);
};

const vrlFiles = (source: string) =>
  `/api/v1/apps/dfe-transform-vrl/${source}/files/transforms`;

export const writeProgram = (source: string) =>
  owned.write('PUT', `${vrlFiles(source)}/${source}.vrl`, {
    content: '.dfe_seeded = true\n',
  });

/** A two-version VRL artefact, linked into a source's transform at version 1. */
export const makeLinkedArtefact = async (
  artefact: string,
  source: string,
  filename: string,
) => {
  await owned.create('/api/v1/library', `/api/v1/library/${artefact}`, {
    name: artefact,
    kind: 'vrl',
    content: '.dfe_artefact = 1\n',
  });
  await owned.write('POST', `/api/v1/library/${artefact}/versions`, {
    content: '.dfe_artefact = 2\n',
  });
  await owned.write('POST', `${vrlFiles(source)}/link`, {
    name: filename,
    artifact: artefact,
    version: 1,
  });
};

export const openSource = async (page: Page, name: string) => {
  await page.goto(`${BASE_URL}/sources`);
  // The row's hover actions sit over its right-hand side, so the click lands on
  // the label's leading edge rather than the row centre.
  await page
    .getByTestId(`source-tree-item-${name}`)
    .click({ position: { x: 2, y: 2 } });
  // Selecting a source rewrites the query, and every tab reads the selection from it.
  await expect(page).toHaveURL(
    (url) => url.searchParams.get('source_name') === name,
  );
};

export const openProcessingTab = async (page: Page, name: string) => {
  await openSource(page, name);
  await page.getByRole('tab', { name: 'Processing', exact: true }).click();
};
