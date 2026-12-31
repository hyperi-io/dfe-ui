import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewRuleDetailTabs } from '.';

const { replace, searchParamsRef } = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParamsRef: {
    current: new URLSearchParams('name=r_bravo&tab=executions'),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => searchParamsRef.current,
  usePathname: () => '/rules',
}));

vi.mock('@/RulesV2/contexts/ListRulesContextV2', () => ({
  useListRulesContext: () => ({ selectedRuleName: 'r_bravo' }),
}));

vi.mock('@/RulesV2/hooks/useFetchRuleDetail', () => ({
  useFetchRuleDetail: () => ({
    data: {
      name: 'r_bravo',
      display_name: 'Bravo',
      associated_hunt_count: 0,
    },
    isLoading: false,
    error: null,
  }),
}));

vi.mock('./Executions', () => ({
  ExecutionsTab: () => <div>Executions body</div>,
}));
vi.mock('./ViewRuleDetail', () => ({
  ViewRuleDetail: () => <div>Configuration body</div>,
}));
vi.mock('./RuleDetailActionMenu', () => ({
  RuleDetailActionMenu: () => null,
}));
vi.mock('./ViewRuleDetail/HuntBanner', () => ({
  HuntBanner: () => null,
}));

const { wrapper } = buildTestWrapper().withTheme();

describe('ViewRuleDetailTabs tab parameter', () => {
  beforeEach(() => {
    replace.mockClear();
    searchParamsRef.current = new URLSearchParams(
      'name=r_bravo&tab=executions',
    );
  });

  it('opens the tab named in the URL', () => {
    render(<ViewRuleDetailTabs />, { wrapper });

    expect(screen.getByRole('tab', { name: 'Executions' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Executions body')).toBeInTheDocument();
  });

  it('writes the parameter when Executions is opened', async () => {
    searchParamsRef.current = new URLSearchParams('name=r_bravo');
    const user = userEvent.setup();
    render(<ViewRuleDetailTabs />, { wrapper });

    await user.click(screen.getByRole('tab', { name: 'Executions' }));

    expect(replace).toHaveBeenCalledWith('/rules?name=r_bravo&tab=executions');
  });

  it('drops the parameter when Configuration Details is opened', async () => {
    const user = userEvent.setup();
    render(<ViewRuleDetailTabs />, { wrapper });

    await user.click(
      screen.getByRole('tab', { name: 'Configuration Details' }),
    );

    expect(replace).toHaveBeenCalledWith('/rules?name=r_bravo');
  });

  it('opens Configuration Details when the parameter is not a rule tab', () => {
    searchParamsRef.current = new URLSearchParams('name=r_bravo&tab=nope');
    render(<ViewRuleDetailTabs />, { wrapper });

    expect(
      screen.getByRole('tab', { name: 'Configuration Details' }),
    ).toHaveAttribute('aria-selected', 'true');
  });
});
