import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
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
import { HuntSelect } from '.';

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const hunt = (name: string, display_name: string) => ({ name, display_name });

/** Serves one hunt, and another once searched for, failing while `down`. */
const show = async (down = { now: false }) => {
  server.use(
    API_CONFIG_MOCKS.auth.me.get.success({
      mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions: ['*'] },
    }),
    http.get(API_CONFIG_MOCKS.hunts.default.mockedUrl, ({ request }) => {
      if (down.now) {
        return HttpResponse.json(
          { title: 'Unavailable', detail: 'no hunt store' },
          { status: 422 },
        );
      }
      const search = new URL(request.url).searchParams.get('search');
      const items = [
        search ? hunt('acme_logins', 'Night watch') : hunt('old', 'Old hunt'),
      ];
      return HttpResponse.json({ items, total_size: 1 });
    }),
  );
  const onChange = vi.fn();
  const { wrapper } = buildTestWrapper().withTheme().withReactQuery();
  render(<HuntSelect onChange={onChange} />, { wrapper });
  const user = userEvent.setup();
  const picker = await screen.findByRole('combobox');
  await user.click(picker);
  // Keys go by `keyCode`, which user-event leaves unset.
  const enter = () => fireEvent.keyDown(picker, { key: 'Enter', keyCode: 13 });
  return { user, picker, enter, onChange };
};

describe('HuntSelect', () => {
  it('takes no hunt on Enter before the search answers', async () => {
    const { user, picker, enter, onChange } = await show();
    await screen.findByTitle('Old hunt');

    await user.type(picker, 'acme');
    enter();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('offers a match the engine found by more than the title', async () => {
    const { user, picker, enter, onChange } = await show();
    await screen.findByTitle('Old hunt');

    await user.type(picker, 'acme');

    expect(await screen.findByTitle('Night watch')).toBeInTheDocument();
    enter();
    expect(onChange).toHaveBeenCalledWith('acme_logins', expect.anything());
  });

  it('shows why the hunts could not be read, and reads again', async () => {
    const down = { now: true };
    const { user } = await show(down);

    expect(await screen.findByText('no hunt store')).toBeInTheDocument();
    down.now = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByTitle('Old hunt')).toBeInTheDocument();
  });
});
