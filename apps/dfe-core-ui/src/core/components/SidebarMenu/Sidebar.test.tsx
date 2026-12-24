import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { Sidebar } from './index';
import { server } from './SuiteVersion/SuiteVersion.mocks';

// 'bypass', not 'error': Sidebar also mounts the RBAC-gated SidebarMenu, whose
// own network needs are covered by SidebarMenu.test.tsx, not this file.
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

describe('Sidebar footer version', () => {
  // The bottom-left is the one place the deployed suite version lives now; the
  // full VersionFooter/SuiteVersion behaviour is covered in SuiteVersion.test.tsx.
  it('shows the suite version from the API when expanded', async () => {
    server.use(
      API_CONFIG_MOCKS.system.version.get.success({
        mockedResponse: {
          stack: '2.2.0-rc.13',
          engine: '1.19.12',
          schemas: '1.9.4',
          ui: null,
          source: 'deploy-repo',
          python_version: '3.12.12',
          apps: {
            'dfe-core-ui': '1.0.0',
            'dfe-core-api': '1.0.0',
            'dfe-core-db': '1.0.0',
            'dfe-core-auth': '1.0.0',
            'dfe-core-storage': '1.0.0',
            'dfe-core-messaging': '1.0.0',
          },
        },
      }),
    );

    render(<Sidebar />, { wrapper });

    expect(await screen.findByText('2.2.0-rc.13')).toBeInTheDocument();
  });
});

// jsdom has no layout, so these pin the structure that keeps the footer off the
// nav: the footer sits in the column's flow and the menu box is sized by flex,
// not by a window-height sum that ignores how tall the footer is.
describe('Sidebar footer and menu share one column', () => {
  it.each([
    { state: 'expanded', collapse: false },
    { state: 'collapsed', collapse: true },
  ])('the footer is in flow when $state', async ({ collapse }) => {
    const user = userEvent.setup();
    render(<Sidebar />, { wrapper });

    if (collapse) {
      await user.click(
        screen.getByRole('button', { name: 'Collapse sidebar' }),
      );
      expect(
        screen.getByRole('button', { name: 'Expand sidebar' }),
      ).toBeInTheDocument();
    }

    const footer = screen.getByRole('button', {
      name: 'Settings actions',
    }).parentElement;
    expect(footer).not.toHaveClass('absolute');
    expect(footer).toHaveClass('shrink-0');

    const menuBox = screen.getByRole('list').parentElement;
    expect(menuBox).toHaveClass('flex-1', 'min-h-0', 'overflow-y-auto');
    expect(menuBox?.style.height).toBe('100%');
    expect(menuBox?.nextElementSibling).toBe(footer);
  });
});

describe('Sidebar width', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    { screenWidth: 'a narrow', narrow: true, button: 'Expand sidebar' },
    { screenWidth: 'a wide', narrow: false, button: 'Collapse sidebar' },
  ])('offers to $button on $screenWidth screen', ({ narrow, button }) => {
    // Stubbed, not spied: another file in the worker may leave matchMedia a
    // mock, which spyOn hands back to call itself.
    const list = window.matchMedia('(max-width: 767px)');
    vi.stubGlobal('matchMedia', (query: string) => ({
      ...list,
      media: query,
      matches: narrow && query.includes('max-width: 767'),
    }));

    render(<Sidebar />, { wrapper });

    expect(screen.getByRole('button', { name: button })).toBeInTheDocument();
  });
});
