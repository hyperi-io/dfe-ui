import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AddFromCatalogueContent } from '.';
import { AddFromCatalogueResponse } from './AddFromCatalogueResponse';

const create = vi.hoisted(() => ({
  answer: undefined as ((response: object) => void) | undefined,
}));
vi.mock('@/core/hooks/useCreateBulkSourceFromCatalogue', () => ({
  useCreateBulkSourceFromCatalogue: ({
    onSuccess,
  }: {
    onSuccess?: (response: object) => void;
  }) => {
    const [data, setData] = useState<object>();
    create.answer = (response) => {
      setData(response);
      onSuccess?.(response);
    };
    return {
      data,
      mutate: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      error: null,
    };
  },
}));
// The picker needs the catalogue, and only the answer matters here.
vi.mock('./AddFromCatalogueTable', () => ({
  AddFromCatalogueTable: () => null,
}));

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withWrapper(({ children }) => <App>{children}</App>);

const PR = 'https://github.com/acme/deploy/pull/7';
const held = {
  created: [],
  failed: [],
  awaiting_review: ['okta', 'zeek'],
  review_required: true,
  pr_url: PR,
};

describe('AddFromCatalogueResponse', () => {
  it('shows the created and failed rows', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AddFromCatalogueResponse
        data={{
          review_required: false,
          created: [
            {
              entry: 'okta',
              source: 'okta',
              current: '1.0.0',
              versions: ['1.0.0'],
              deployed_version: '1.0.0',
            },
          ],
          failed: [
            {
              entry: 'not_okta',
              source: 'not_okta',
              code: 'source_error',
              message: 'source error',
            },
          ],
        }}
      />,
      { wrapper },
    );

    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Toggle failed sources' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Toggle created sources' }),
    );

    expect(screen.getAllByRole('table')).toHaveLength(2);
    expect(screen.getByText('source error')).toBeInTheDocument();
    expect(screen.getByText('View Source')).toBeInTheDocument();
    // The shared table's vertical scroll of max-content collapses this body to nothing.
    expect(container.querySelector('.ant-table-body')).toBeNull();
  });
});

describe('catalogue sources held for review', () => {
  it.each([
    { where: 'the response view', responseController: undefined },
    {
      where: 'a notice where there is no response view',
      responseController: { displayEnabled: false, setResponse: () => {} },
    },
  ])('names each one once, in $where', async ({ responseController }) => {
    render(
      <AddFromCatalogueContent responseController={responseController} />,
      { wrapper },
    );
    act(() => create.answer?.(held));

    expect(
      await screen.findByText('okta is waiting for review'),
    ).toBeInTheDocument();
    expect(screen.getByText('zeek is waiting for review')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: 'Open the review request' }),
    ).toHaveLength(2);
    expect(screen.queryByText(/created$/)).toBeNull();
  });
});

describe('AddFromCatalogueResponse deployment state', () => {
  const row = {
    entry: 'okta',
    source: 'okta',
    current: '1.0.0',
    versions: ['1.0.0'],
  };

  it.each([
    { deployed_version: '1.0.0', icon: 'Deployed' },
    { deployed_version: null, icon: 'Not deployed' },
  ])('marks a source $icon', ({ deployed_version, icon }) => {
    render(
      <AddFromCatalogueResponse
        data={{
          review_required: false,
          created: [{ ...row, deployed_version }],
          failed: [],
        }}
      />,
      { wrapper },
    );

    expect(screen.getByLabelText(icon)).toBeInTheDocument();
  });

  it.each([
    { where: 'the response view', responseController: undefined },
    {
      where: 'a notice where there is no response view',
      responseController: { displayEnabled: false, setResponse: () => {} },
    },
  ])(
    'says what the apps did not take, in $where',
    async ({ responseController }) => {
      render(
        <AddFromCatalogueContent responseController={responseController} />,
        { wrapper },
      );
      act(() =>
        create.answer?.({
          created: [row],
          failed: [],
          apps_sync_error: 'the deploy repo refused the push',
          restart_required: ['kubectl rollout restart deploy/loader'],
        }),
      );

      expect(
        await screen.findByText('the deploy repo refused the push'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('kubectl rollout restart deploy/loader'),
      ).toBeInTheDocument();
    },
  );
});
