import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import type { TRoleListItem } from '@/Settings/hooks/roles/useFetchInfiniteFilteredRoles/types';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { RoleCard } from '.';

vi.mock('@/core/components/RbacProtected/hooks/useRbac', () => ({
  useRbac: () => ({ isAuthorized: true, isLoading: false, isError: false }),
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

describe('RoleCard', () => {
  test.each([
    { name: 'auditor', description: 'Reads audit logs', scoped: false },
    {
      name: `auditor-${'s'.repeat(110)}`,
      description: `Reads ${'audit logs '.repeat(20)}`.trim(),
      scoped: true,
    },
  ])(
    'keeps $name and its description whole on hover',
    async ({ name, description, scoped }) => {
      render(
        <RoleCard
          role={
            {
              name,
              description,
              permissions: ['audit:read'],
              resource_type: 'custom',
              scoped,
            } as TRoleListItem
          }
        />,
        { wrapper },
      );

      expect(screen.getByText(name)).toHaveAttribute('title', name);
      expect(screen.getByText(description)).toHaveAttribute(
        'title',
        description,
      );
      expect(screen.queryByText('Scoped') !== null).toBe(scoped);
      // A clone keeps the scope and nothing can unscope it yet.
      await userEvent.click(
        screen.getByRole('button', { name: 'Role actions' }),
      );
      expect(
        (
          await screen.findByRole('button', { name: `Clone ${name}` })
        ).hasAttribute('disabled'),
      ).toBe(scoped);
    },
  );
});
