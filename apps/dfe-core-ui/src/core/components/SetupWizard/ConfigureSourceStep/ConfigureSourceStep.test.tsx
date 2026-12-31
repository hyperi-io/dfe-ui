import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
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
import { ConfigureSourceStep } from '.';
import { rememberCreatedSources } from './createdSources';

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const step = (goNext = () => {}) => (
  <ConfigureSourceStep goPrevious={() => undefined} goNext={goNext} />
);

const server = setupServer(
  API_CONFIG_MOCKS.sources.catalogueTags.get.success(),
  API_CONFIG_MOCKS.sources.catalogue.get.success(),
);

describe('ConfigureSourceStep', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
    server.listen({ onUnhandledRequest: 'bypass' });
  });
  afterEach(() => {
    server.resetHandlers();
    window.sessionStorage.clear();
  });
  afterAll(() => {
    server.close();
    vi.unstubAllGlobals();
  });

  it('still shows the created sources after the step is left and opened again', () => {
    rememberCreatedSources(2);

    const first = render(step(), { wrapper });
    expect(
      screen.getByText('2 sources created successfully'),
    ).toBeInTheDocument();
    first.unmount();

    render(step(), { wrapper });
    expect(
      screen.getByText('2 sources created successfully'),
    ).toBeInTheDocument();
  });

  it.each([
    {
      outcome: 'keeps the step and says why an entry was refused',
      failed: [
        { entry: 'okta', source: 'okta', code: 'x', message: 'Name is taken' },
      ],
      leave: false,
    },
    {
      outcome: 'moves nothing once the step is left',
      failed: [],
      leave: true,
    },
  ])('$outcome', async ({ failed, leave }) => {
    let answered = false;
    server.use(
      http.post('/api/v1/sources/from-catalogue', async () => {
        await delay(100);
        answered = true;
        return HttpResponse.json({ created: [], failed });
      }),
    );
    const user = userEvent.setup();
    const goNext = vi.fn();
    const view = render(step(goNext), { wrapper });

    await user.click(await screen.findByRole('button', { name: /string/ }));
    await user.click(await screen.findByLabelText('Select row 1'));
    await user.click(screen.getByRole('button', { name: 'Review Catalogues' }));
    await user.click(screen.getByRole('button', { name: 'Upload Catalogues' }));
    if (leave) view.unmount();

    await waitFor(() => expect(answered).toBe(true));
    await delay(50);
    expect(goNext).not.toHaveBeenCalled();
    expect(screen.queryByText(/sources created successfully/)).toBeNull();
    expect(screen.queryByText('okta: Name is taken') !== null).toBe(!leave);
  });
});
