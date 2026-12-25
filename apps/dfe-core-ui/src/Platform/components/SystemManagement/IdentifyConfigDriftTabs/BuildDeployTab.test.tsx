import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { BuildDeployTab } from './BuildDeployTab';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const appliedSources = ['alpha', 'beta', 'gamma'].map((source) => ({
  source,
  version: '2',
}));

const notFound = {
  source: 'gamma',
  code: 'not_found',
  error: "Source 'gamma' not found",
};

/** The engine marks a held deploy with a header as well as in the body. */
const deploy = async (answer: Record<string, unknown>) => {
  server.use(
    http.post(API_CONFIG_MOCKS.sources.bulk.mockedUrl, () =>
      HttpResponse.json(
        { action: 'deploy', ...answer },
        {
          status: 202,
          headers: answer.review_required
            ? { 'X-DFE-Review-Required': 'true' }
            : {},
        },
      ),
    ),
  );
  const user = userEvent.setup();
  const { wrapper } = buildTestWrapper().withReactQuery();
  render(
    <App>
      <BuildDeployTab appliedSources={appliedSources} />
    </App>,
    { wrapper },
  );
  await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
  await user.click(
    screen.getByRole('button', { name: 'Update Configurations' }),
  );
};

const line = (expected: RegExp) =>
  screen.getByText(
    (_, node) =>
      node?.childElementCount === 0 && expected.test(node.textContent ?? ''),
  );

describe('BuildDeployTab', () => {
  test.each([
    {
      outcome: 'every source queued',
      answer: { succeeded: ['alpha', 'beta', 'gamma'] },
      title: '3 queued to deploy',
      lines: [],
    },
    {
      outcome: 'a queued, a held and a failed source',
      answer: {
        review_required: true,
        succeeded: ['alpha'],
        awaiting_review: ['beta'],
        failed: [notFound],
      },
      title: '1 queued to deploy, 1 waiting for review, 1 failed',
      lines: [
        /^Nothing is applied yet for beta\./,
        /^gamma failed: Source 'gamma' not found$/,
      ],
    },
    {
      outcome: 'every source held',
      answer: {
        review_required: true,
        awaiting_review: ['alpha', 'beta', 'gamma'],
      },
      title: '3 waiting for review',
      lines: [/^Nothing is applied yet for alpha, beta, gamma\./],
    },
    {
      outcome: 'a failed source and nothing held',
      answer: { succeeded: ['alpha', 'beta'], failed: [notFound] },
      title: '2 queued to deploy, 1 failed',
      lines: [/^gamma failed: Source 'gamma' not found$/],
    },
  ])('reports $outcome', async ({ answer, title, lines }) => {
    await deploy(answer);

    expect(await screen.findByText(title)).toBeInTheDocument();
    for (const expected of lines) {
      expect(line(expected)).toBeInTheDocument();
    }
  });
});
