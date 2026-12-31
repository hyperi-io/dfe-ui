import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import {
  MOCK_SOURCE_NAME,
  server,
} from '@/Sources/hooks/useFetchInfiniteSourceColumns/useFetchInfiniteSourceColumns.mocks';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SourceColumnsTabContent } from '.';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const testWrapper = buildTestWrapper().withTheme().withReactQuery();
const { wrapper } = testWrapper;

describe('SourceColumnsTabContent', () => {
  it('shows each column cardinality beside its attributes', async () => {
    render(
      <SourceColumnsTabContent
        source_name={MOCK_SOURCE_NAME}
        version="1.0.0"
      />,
      { wrapper },
    );

    expect((await screen.findAllByText('Cardinality')).length).toBeGreaterThan(
      0,
    );
    expect((await screen.findAllByText('low')).length).toBeGreaterThan(0);
  });

  it.each([
    {
      shows: 'the columns of the version asked for',
      total_size: 1,
      text: 'column of 2.0.0',
    },
    {
      shows: 'a count for rows that come with no total',
      total_size: 0,
      text: '1 columns',
    },
  ])('shows $shows', async ({ total_size, text }) => {
    server.use(
      http.get(
        API_CONFIG_MOCKS.sources.sourceColumns.mockedUrl.replace(
          '{name}',
          MOCK_SOURCE_NAME,
        ),
        ({ request }) => {
          const version = new URL(request.url).searchParams.get('version');
          return HttpResponse.json({
            items: [
              {
                name: 'host',
                type: 'String',
                use_case: 'none',
                description: `column of ${version}`,
              },
            ],
            next_page_token: null,
            total_size,
          });
        },
      ),
    );
    render(
      <SourceColumnsTabContent
        source_name={MOCK_SOURCE_NAME}
        version="2.0.0"
      />,
      { wrapper },
    );

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('keeps the rows when a later read fails', async () => {
    render(
      <SourceColumnsTabContent
        source_name={MOCK_SOURCE_NAME}
        version="1.0.0"
      />,
      { wrapper },
    );
    expect((await screen.findAllByText('low')).length).toBeGreaterThan(0);

    server.use(
      http.get(
        API_CONFIG_MOCKS.sources.sourceColumns.mockedUrl.replace(
          '{name}',
          MOCK_SOURCE_NAME,
        ),
        () => HttpResponse.json({ detail: 'down' }, { status: 500 }),
      ),
    );
    await testWrapper.queryClient?.invalidateQueries();

    expect(
      await screen.findByText('Could not refresh the source columns'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('low').length).toBeGreaterThan(0);
  });

  it('shows each attribute as its own badge', async () => {
    server.use(
      http.get(
        API_CONFIG_MOCKS.sources.sourceColumns.mockedUrl.replace(
          '{name}',
          MOCK_SOURCE_NAME,
        ),
        () =>
          HttpResponse.json({
            items: [
              {
                name: 'host',
                type: 'String',
                use_case: 'none',
                attribute: ['lowcardinality', 'not_null'],
                cardinality: 'low',
                description: '',
              },
            ],
            next_page_token: null,
            total_size: 1,
          }),
      ),
    );
    render(
      <SourceColumnsTabContent
        source_name={MOCK_SOURCE_NAME}
        version="1.0.0"
      />,
      { wrapper },
    );

    expect(await screen.findByText('lowcardinality')).toBeInTheDocument();
    expect(screen.getByText('not_null')).toBeInTheDocument();
    expect(
      screen.queryByText('lowcardinalitynot_null'),
    ).not.toBeInTheDocument();
  });
});
