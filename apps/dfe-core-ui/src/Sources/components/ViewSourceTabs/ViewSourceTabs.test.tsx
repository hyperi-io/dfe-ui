import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ViewSourceDetailTabs } from '.';

const { replace, searchParamsRef, detailsRef } = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParamsRef: {
    current: new URLSearchParams(
      'source_name=main&source_version=1.0.0&tab=processing',
    ),
  },
  detailsRef: {
    current: { isMetaSchemaDefined: false, isDeployed: true },
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => searchParamsRef.current,
  usePathname: () => '/sources',
}));

vi.mock('@/Sources/contexts/SourceDetailsContext', () => ({
  useSourceDetailsContext: () => detailsRef.current,
}));

vi.mock('@/Sources/contexts/ListSourcesContext', () => ({
  useListSourcesContext: () => ({ setSelectedSource: vi.fn() }),
}));

vi.mock('@/Sources/components/SourceTransformSelector', () => ({
  SourceTransformSelector: () => null,
}));
vi.mock('@/Sources/components/ViewSourceTabs/SourceFlowTabContent', () => ({
  SourceFlowTabContent: () => null,
}));
vi.mock(
  '@/Sources/components/ViewSourceTabs/SourceProcessingTabContent',
  () => ({
    SourceProcessingTabContent: () => null,
  }),
);
vi.mock('./ConfigurationDetailsTabContent', () => ({
  ConfigurationDetailsTabContent: () => null,
}));
vi.mock('./SampleEventsTabContent', async () => {
  const { usePromoteRowsContext } =
    await import('./contexts/PromoteRows.context');
  return {
    SampleEventsTabContent: () => {
      const { fieldsToPromote, handleAddPromoteField } =
        usePromoteRowsContext();
      return (
        <button type="button" onClick={() => handleAddPromoteField('user')}>
          Picked {fieldsToPromote.size}
        </button>
      );
    },
  };
});
vi.mock('./SourceBuildDeployTabContent', () => ({
  SourceBuildDeployTabContent: () => null,
}));
vi.mock('./SourceColumnsTabContent', () => ({
  SourceColumnsTabContent: () => null,
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

const renderTabs = (sourceName: string) =>
  render(
    <ViewSourceDetailTabs
      {...({
        selectedSourceName: sourceName,
        selectedSourceVersion: '1.0.0',
        version: {},
      } as React.ComponentProps<typeof ViewSourceDetailTabs>)}
    />,
    { wrapper },
  );

describe('ViewSourceDetailTabs tab persistence', () => {
  beforeEach(() => {
    replace.mockClear();
  });

  it('opens Flow when the named tab is not on this source', () => {
    searchParamsRef.current = new URLSearchParams(
      'source_name=main&source_version=1.0.0&tab=processing',
    );
    detailsRef.current = { isMetaSchemaDefined: false, isDeployed: true };

    renderTabs('main');

    expect(replace).toHaveBeenCalledWith(
      '/sources?source_name=main&source_version=1.0.0',
    );
  });

  it('leaves the URL alone while it still names the source left behind', () => {
    searchParamsRef.current = new URLSearchParams(
      'source_name=syslog&source_version=1.0.0&tab=processing',
    );
    detailsRef.current = { isMetaSchemaDefined: false, isDeployed: true };

    renderTabs('main');

    expect(replace).not.toHaveBeenCalled();
  });

  it('keeps a tab this source shows', () => {
    searchParamsRef.current = new URLSearchParams(
      'source_name=syslog&source_version=1.0.0&tab=processing',
    );
    detailsRef.current = { isMetaSchemaDefined: true, isDeployed: true };

    renderTabs('syslog');

    expect(replace).not.toHaveBeenCalled();
  });
});

describe('ViewSourceDetailTabs picked fields', () => {
  it('drops them when another source is selected', async () => {
    searchParamsRef.current = new URLSearchParams('tab=sample-events');
    detailsRef.current = { isMetaSchemaDefined: true, isDeployed: true };
    server.use(
      http.get('/api/v1/schemas/:source/sample-rows', () =>
        HttpResponse.json({ rows: [], columns: [], promoted: [] }),
      ),
    );
    const user = userEvent.setup();
    const tabsFor = (source: string) => (
      <ViewSourceDetailTabs
        {...({
          selectedSourceName: source,
          selectedSourceVersion: '1.0.0',
          version: {},
        } as React.ComponentProps<typeof ViewSourceDetailTabs>)}
      />
    );
    const { rerender } = render(tabsFor('okta'), { wrapper });

    await user.click(await screen.findByRole('button', { name: 'Picked 0' }));
    rerender(tabsFor('github'));

    expect(
      await screen.findByRole('button', { name: 'Picked 0' }),
    ).toBeInTheDocument();
  });
});
