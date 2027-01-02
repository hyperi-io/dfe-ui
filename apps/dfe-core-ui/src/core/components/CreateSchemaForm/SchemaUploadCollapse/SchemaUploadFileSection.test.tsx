import {
  CreateSchemaFormProvider,
  useCreateSchemaFormContext,
} from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context';
import { Form } from '@/core/components/Form';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useState } from 'react';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { SchemaUploadCollapse } from '.';
import { SchemaUploadFileSection } from './SchemaUploadFileSection';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const UploadedNames = () => {
  const { form, uploadedSchemaColumns } = useCreateSchemaFormContext();
  return (
    <Form form={form} initialValues={{ uploadType: 'json' }}>
      <Form.Item name="uploadType" hidden>
        <input />
      </Form.Item>
      <SchemaUploadFileSection />
      <p>
        columns: {uploadedSchemaColumns.map((column) => column.name).join()}
      </p>
    </Form>
  );
};

it.each([
  ['converts', () => HttpResponse.json([{ name: 'old', type: 'string' }])],
  [
    'is rejected',
    () => HttpResponse.json({ detail: 'old file rejected' }, { status: 422 }),
  ],
])('keeps the newer file when the older one %s last', async (_, answerOld) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const answered: string[] = [];
  server.use(
    http.post(
      API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl,
      async () => {
        answered.push('old');
        await held;
        return answerOld();
      },
      { once: true },
    ),
    http.post(API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl, () => {
      answered.push('new');
      return HttpResponse.json([{ name: 'new', type: 'string' }]);
    }),
  );
  const user = userEvent.setup();
  const { container } = render(
    <CreateSchemaFormProvider>
      <UploadedNames />
    </CreateSchemaFormProvider>,
    { wrapper },
  );
  // The upload replaces its input after each file
  const upload = (name: string) =>
    user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['{}'], name, { type: 'application/json' }),
    );

  await upload('old.json');
  await waitFor(() => expect(answered).toContain('old'));
  await upload('new.json');
  expect(await screen.findByText('columns: new')).toBeInTheDocument();

  await act(async () => {
    release();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(screen.getByText('columns: new')).toBeInTheDocument();
  expect(screen.queryByText(/old file rejected/)).not.toBeInTheDocument();
});

const upload = (
  user: ReturnType<typeof userEvent.setup>,
  container: HTMLElement,
  name: string,
) =>
  // The upload replaces its input after each file
  user.upload(
    container.querySelector<HTMLInputElement>('input[type="file"]')!,
    new File(['{}'], name, { type: 'application/json' }),
  );

const Reopenable = () => {
  const [open, setOpen] = useState(true);
  const { form, uploadedSchemaColumns } = useCreateSchemaFormContext();
  return (
    <Form form={form} initialValues={{ uploadType: 'json' }}>
      <Form.Item name="uploadType" hidden>
        <input />
      </Form.Item>
      <button type="button" onClick={() => setOpen((shown) => !shown)}>
        toggle upload
      </button>
      {open && <SchemaUploadFileSection />}
      <p>
        columns: {uploadedSchemaColumns.map((column) => column.name).join()}
      </p>
    </Form>
  );
};

const renderReopenable = () =>
  render(
    <CreateSchemaFormProvider>
      <Reopenable />
    </CreateSchemaFormProvider>,
    { wrapper },
  );

it('clears the old columns while the new file converts', async () => {
  server.use(
    http.post(
      API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl,
      () => HttpResponse.json([{ name: 'old', type: 'string' }]),
      { once: true },
    ),
    http.post(API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl, async () => {
      await delay('infinite');
    }),
  );
  const user = userEvent.setup();
  const { container } = renderReopenable();

  await upload(user, container, 'old.json');
  expect(await screen.findByText('columns: old')).toBeInTheDocument();
  await upload(user, container, 'new.json');

  expect(screen.getByText('columns:')).toBeInTheDocument();
});

it('keeps the newer file chosen after the panel reopens', async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let asked = false;
  server.use(
    http.post(
      API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl,
      async () => {
        asked = true;
        await held;
        return HttpResponse.json([{ name: 'old', type: 'string' }]);
      },
      { once: true },
    ),
    http.post(API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl, () =>
      HttpResponse.json([{ name: 'new', type: 'string' }]),
    ),
  );
  const user = userEvent.setup();
  const { container } = renderReopenable();

  await upload(user, container, 'old.json');
  await waitFor(() => expect(asked).toBe(true));
  await user.click(screen.getByRole('button', { name: 'toggle upload' }));
  await user.click(screen.getByRole('button', { name: 'toggle upload' }));
  await upload(user, container, 'new.json');
  expect(await screen.findByText('columns: new')).toBeInTheDocument();

  await act(async () => {
    release();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(screen.getByText('columns: new')).toBeInTheDocument();
});

const Panes = () => {
  const { form } = useCreateSchemaFormContext();
  return (
    <Form form={form} initialValues={{ uploadType: 'json' }}>
      <SchemaUploadCollapse />
    </Form>
  );
};

const renderPanes = async () => {
  const user = userEvent.setup();
  const { container } = render(
    <CreateSchemaFormProvider>
      <Panes />
    </CreateSchemaFormProvider>,
    { wrapper },
  );
  await upload(user, container, 'auth.json');
  return user;
};

it.each([
  {
    state: 'converting',
    answer: async () => {
      await delay('infinite');
    },
    says: 'Converting the file...',
  },
  {
    state: 'rejected',
    answer: () =>
      HttpResponse.json({ detail: 'no mappings here' }, { status: 422 }),
    says: 'no mappings here',
  },
])(
  'shows a file that is $state in the columns pane',
  async ({ answer, says }) => {
    server.use(
      http.post(API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl, answer),
    );
    await renderPanes();

    await waitFor(() =>
      expect(screen.getByRole('tabpanel')).toHaveTextContent(says),
    );
  },
);

it('drops the file and its error when the schema type changes', async () => {
  server.use(
    http.post(API_CONFIG_MOCKS.schemas.elasticConvert.mockedUrl, () =>
      HttpResponse.json({ detail: 'no mappings here' }, { status: 422 }),
    ),
  );
  const user = await renderPanes();
  expect(await screen.findAllByText('no mappings here')).not.toHaveLength(0);

  await user.click(screen.getByText('DFE CSV'));

  await waitFor(() =>
    expect(screen.queryByText('no mappings here')).not.toBeInTheDocument(),
  );
  expect(screen.queryByText('auth.json')).not.toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: /Uploaded/ })).toBeNull();
});
