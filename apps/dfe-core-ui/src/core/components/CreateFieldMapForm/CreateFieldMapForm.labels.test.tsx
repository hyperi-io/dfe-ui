import { Form } from '@/core/components/Form';
import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Input } from 'antd';
import { http } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CreateFieldMapForm } from '.';
import { CreateFieldMapDrawer } from '@/core/components/CreateFieldMapDrawer';

// jsdom has no IntersectionObserver; the source and field-map pickers page on one.
class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.sources.default.get.success(),
  API_CONFIG_MOCKS.fieldMaps.default.get.success(),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

describe('CreateFieldMapForm labels', () => {
  it('labels its own fields when the source form beside it uses the same names', async () => {
    render(
      <>
        {/* The source form's Views tab opens this form over its own fields. */}
        <Form>
          <Form.Item name="source" label="Source Name">
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input />
          </Form.Item>
        </Form>
        <section aria-label="Create New Standard">
          <CreateFieldMapForm
            onFinish={() => undefined}
            isPending={false}
            error={null}
            initialValues={{
              standard: '',
              source: 'shared-probe',
              mappings: [],
            }}
            disabledFields={{ source: true }}
          />
        </section>
      </>,
      { wrapper },
    );

    const fieldMapForm = within(
      screen.getByRole('region', { name: 'Create New Standard' }),
    );
    expect(
      fieldMapForm.getByPlaceholderText('Enter description'),
    ).toHaveAccessibleName('Description');
    expect(
      await fieldMapForm.findByRole('combobox', { name: 'Source' }),
    ).toBeDisabled();
  });
});

describe('CreateFieldMapDrawer', () => {
  it('holds the form and the drawer until the save is answered', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/v1/field-maps', () => new Promise<never>(() => {})),
    );
    render(<CreateFieldMapDrawer />, { wrapper });
    const press = async (name: RegExp) =>
      user.click((await screen.findAllByRole('button', { name })).at(-1)!);

    await press(/Add Field Map/);
    await user.type(screen.getByLabelText(/^Standard Name/), 'ecs');
    await user.type(screen.getByLabelText('Standard field'), 'host.name');
    await user.type(screen.getByLabelText('Source field'), 'host');
    await press(/Add Field Map/);

    await waitFor(() =>
      expect(screen.getByLabelText(/^Standard Name/)).toBeDisabled(),
    );
    expect(screen.getByLabelText('Standard field')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
  });
});
