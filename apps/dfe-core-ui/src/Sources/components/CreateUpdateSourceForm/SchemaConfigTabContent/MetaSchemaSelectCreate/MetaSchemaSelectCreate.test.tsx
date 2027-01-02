import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { delay, http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { MetaSchemaSelectCreate } from '.';

const form = vi.hoisted(() => ({
  schema_type: 'meta',
  path: 'network',
  name: 'dns',
  version: '1.0.0',
  type: 'model',
  description: 'DNS queries',
  select: [{ name: 'timestamp' }],
}));

// The schema form needs column tables, and only what it submits matters here.
vi.mock('@/core/contexts/CreateSchemaReviewContext', () => ({
  useCreateSchemaReviewContext: () => ({
    isReviewing: true,
    reviewValues: form,
    handleReset: () => {},
    setFormErrorMessage: () => {},
  }),
  CreateSchemaReviewProvider: ({ children }: { children: ReactNode }) =>
    children,
}));
vi.mock('@/core/components/CreateSchemaForm', () => ({
  CreateSchemaForm: () => null,
}));
vi.mock('@/core/components/ReviewCreateSchemaForm', () => ({
  ReviewCreateSchemaForm: ({
    onFinish,
  }: {
    onFinish: (values: object) => void;
  }) => (
    <button type="button" onClick={() => onFinish(form)}>
      Save schema
    </button>
  ),
}));

const PR = 'https://github.com/acme/deploy/pull/7';

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// A notice renders outside the source form, over its submit button.
it('shows a held schema beside the select it was added from', async () => {
  server.use(
    http.get('/api/v1/schemas', () =>
      HttpResponse.json({ items: [], next_page_token: null }),
    ),
    http.post('/api/v1/schemas/*', () =>
      HttpResponse.json(
        { path: 'meta/network/dns', current: '1.0.0', versions: {} },
        {
          headers: {
            'X-DFE-Review-Required': 'true',
            'X-DFE-PR-Url': PR,
          },
        },
      ),
    ),
  );
  const user = userEvent.setup();
  const { container } = render(<MetaSchemaSelectCreate />, { wrapper });

  await user.click(await screen.findByRole('button', { name: /Add Schema/ }));
  await user.click(screen.getByRole('button', { name: 'Save schema' }));

  const inline = within(container);
  expect(
    await inline.findByText('meta/network/dns was sent for review'),
  ).toBeInTheDocument();
  expect(
    inline.getByText('The schema exists once a reviewer accepts it.'),
  ).toBeInTheDocument();
  expect(
    inline.getByRole('link', { name: 'Open the review request' }),
  ).toHaveAttribute('href', PR);
});

it('keeps the schema drawer while the schema is being created', async () => {
  server.use(
    http.get('/api/v1/schemas', () =>
      HttpResponse.json({ items: [], next_page_token: null }),
    ),
    http.post('/api/v1/schemas/*', () => delay('infinite')),
  );
  const user = userEvent.setup();
  render(<MetaSchemaSelectCreate />, { wrapper });

  await user.click(await screen.findByRole('button', { name: /Add Schema/ }));
  await user.click(screen.getByRole('button', { name: 'Save schema' }));

  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled(),
  );
});

it.each([
  { read: 'the schema list', value: undefined, failing: null },
  {
    read: 'the selected schema alone',
    value: 'meta/network/late',
    failing: 'meta/network/late',
  },
])(
  'says why $read could not be read and reads it again',
  async ({ value, failing }) => {
    let asked = 0;
    server.use(
      http.get('/api/v1/schemas', ({ request }) => {
        const search = new URL(request.url).searchParams.get('search');
        if (search === failing) asked += 1;
        return search === failing && asked === 1
          ? HttpResponse.json({ detail: 'registry offline' }, { status: 500 })
          : HttpResponse.json({ items: [], next_page_token: null });
      }),
    );
    const user = userEvent.setup();
    render(<MetaSchemaSelectCreate value={value} />, { wrapper });

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(screen.queryByText('Error fetching schemas')).toBeNull(),
    );
    expect(asked).toBe(2);
  },
);

it('gets the versions of a selected schema beyond the first page', async () => {
  const name = 'meta/network/late';
  server.use(
    http.get('/api/v1/schemas', ({ request }) => {
      const wanted = new URL(request.url).searchParams.get('search') === name;
      return HttpResponse.json({
        items: wanted ? [{ name, versions: ['1.0.0', '2.0.0'] }] : [],
        next_page_token: null,
      });
    }),
  );
  const onChange = vi.fn();
  render(<MetaSchemaSelectCreate value={name} onChange={onChange} />, {
    wrapper,
  });

  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith(
      name,
      { versions: ['1.0.0', '2.0.0'] },
      '_load',
    ),
  );
});
