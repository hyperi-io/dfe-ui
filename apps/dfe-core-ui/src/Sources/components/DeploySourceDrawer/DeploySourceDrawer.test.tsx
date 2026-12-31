import { DeployedSourceDetails } from '@/Sources/components/DeployedSourceDetails';
import { SourceBuildDeployTabContent } from '@/Sources/components/ViewSourceTabs/SourceBuildDeployTabContent';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DeploySourceDrawer } from '.';

// PlanSourceDetails transitively loads AceEditor, which needs a global `ace`.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => null,
}));

const { deployCallbacks } = vi.hoisted(() => ({
  deployCallbacks: {
    onSuccess: undefined as ((response?: object) => void) | undefined,
  },
}));

vi.mock('@/Sources/hooks/useDeploySource', () => ({
  useDeploySource: ({
    onSuccess,
  }: {
    onSuccess?: (response?: object) => void;
  }) => {
    deployCallbacks.onSuccess = onSuccess;
    return {
      mutate: vi.fn(),
      data: undefined,
      isPending: false,
      error: null,
      reset: vi.fn(),
    };
  },
}));

const { plan } = vi.hoisted(() => ({
  plan: { data: undefined as object | undefined },
}));

vi.mock('@/Sources/hooks/usePlanSource', () => ({
  usePlanSource: () => ({
    mutate: vi.fn(),
    data: plan.data,
    isPending: false,
    error: null,
  }),
}));

const { granted } = vi.hoisted(() => ({
  granted: new Set(['source_deploy', 'source_write']),
}));

vi.mock('@/core/components/RbacProtected', async () => {
  const { createContext, useContext } = await import('react');
  const Allowed = createContext(true);
  const RbacProtected = Object.assign(
    ({ action, children }: { action: string; children: ReactNode }) => (
      <Allowed.Provider value={granted.has(action)}>
        {children}
      </Allowed.Provider>
    ),
    {
      Unrestricted: ({ children }: { children: ReactNode }) =>
        useContext(Allowed) ? children : null,
      Restricted: ({ children }: { children: ReactNode }) =>
        useContext(Allowed) ? null : children,
      rbacActions: {
        source_deploy: 'source_deploy',
        source_write: 'source_write',
      },
    },
  );
  return { RbacProtected };
});

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

const PR = 'https://github.com/acme/deploy/pull/7';
const WAITING =
  'Nothing is applied yet. The engine deploys this version once a reviewer accepts it.';
const held = {
  source_name: 'okta',
  version: '1.0.0',
  dry_run: false,
  applied: false,
  create_table: 'CREATE TABLE okta',
  statements_applied: 0,
  review_required: true,
  pr_url: PR,
};

describe('DeploySourceDrawer', () => {
  it('closes the deploy drawer after a successful deploy', async () => {
    const user = userEvent.setup();
    const onDeploySuccess = vi.fn();

    render(
      <DeploySourceDrawer
        source_name="test"
        version="1.0.0"
        onSuccess={{ onDeploySuccess }}
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('button', { name: /Deploy/ }));

    expect(screen.getByText('Deploy Source')).toBeInTheDocument();

    act(() => {
      deployCallbacks.onSuccess?.({ applied: true });
    });

    expect(onDeploySuccess).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByText('Deploy Source')).not.toBeInTheDocument();
    });
  });
});

describe('a deploy held for review', () => {
  // The build and deploy tab's card says it is waiting, so the drawer adds no notice.
  it('closes the drawer without saying it applied', async () => {
    const onDeploySuccess = vi.fn();
    render(
      <DeploySourceDrawer
        source_name="okta"
        version="1.0.0"
        onSuccess={{ onDeploySuccess }}
      />,
      { wrapper },
    );
    await userEvent.click(screen.getByRole('button', { name: /Deploy/ }));

    act(() => deployCallbacks.onSuccess?.(held));

    expect(onDeploySuccess).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByText('Deploy Source')).not.toBeInTheDocument();
    });
    expect(screen.queryByText(WAITING)).toBeNull();
  });

  it.each([
    {
      where: 'the stored deployment',
      title: 'Waiting for review',
      show: async () => {
        render(
          <DeployedSourceDetails data={held} isPending={false} error={null} />,
          { wrapper },
        );
      },
    },
    {
      where: 'the build and deploy tab',
      title: 'okta is waiting for review',
      show: async () => {
        render(
          <SourceBuildDeployTabContent
            source_name="okta"
            source_version="1.0.0"
            build_result={{ ddl: {} } as never}
            deploy_result={held}
          />,
          { wrapper },
        );
      },
    },
  ])('says it is waiting in $where', async ({ title, show }) => {
    await show();

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(WAITING)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    expect(screen.queryByText(/Unable to apply/)).toBeNull();
    expect(screen.queryByText('DDL Executed')).toBeNull();
  });

  it('titles the stored statements as still to apply', async () => {
    render(
      <DeployedSourceDetails
        data={{ ...held, views: { okta_ecs: 'CREATE VIEW okta_ecs' } }}
        isPending={false}
        error={null}
      />,
      { wrapper },
    );

    expect(await screen.findByText('DDL to apply')).toBeInTheDocument();
    expect(screen.getByText('Views to apply')).toBeInTheDocument();
    expect(screen.queryByText(/Executed/)).toBeNull();
  });
});

describe('confirming a plan', () => {
  it.each([
    { role: 'writes and deploys', write: true },
    { role: 'deploys only', write: false },
  ])('is offered to a role that $role: $write', async ({ write }) => {
    plan.data = { ready: true, source_name: 'okta', version: '1.0.0' };
    if (!write) granted.delete('source_write');
    const user = userEvent.setup();
    render(<DeploySourceDrawer source_name="okta" version="1.0.0" />, {
      wrapper,
    });

    await user.click(screen.getByRole('button', { name: /Deploy/ }));

    const [, confirm] = screen.getAllByRole('button', {
      name: /Deploy/,
      hidden: true,
    });
    expect((confirm as HTMLButtonElement).disabled).toBe(!write);

    plan.data = undefined;
    granted.add('source_write');
  });
});
