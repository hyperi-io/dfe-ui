import {
  CreateSchemaFormProvider,
  useCreateSchemaFormContext,
} from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context';
import { Form } from '@/core/components/Form';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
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
