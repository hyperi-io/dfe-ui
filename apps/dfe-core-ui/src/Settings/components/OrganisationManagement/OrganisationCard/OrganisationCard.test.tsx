import type { TOrganisationListSummary } from '@/core/hooks/useFetchInfiniteFilteredOrganisations/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { OrganisationCard } from '.';

vi.mock('@/core/components/RbacProtected/hooks/useRbac', () => ({
  useRbac: () => ({ isAuthorized: true, isLoading: false, isError: false }),
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const openMenu = async (organisation: Partial<TOrganisationListSummary>) => {
  const user = userEvent.setup();
  render(
    <OrganisationCard
      organisation={organisation as TOrganisationListSummary}
    />,
    { wrapper },
  );
  await user.click(
    screen.getByRole('button', {
      name: `${organisation.display_name} actions`,
    }),
  );
  return {
    deleteButton: await screen.findByRole('button', {
      name: `Delete ${organisation.display_name}`,
    }),
  };
};

describe('OrganisationCard', () => {
  test.each([
    {
      org_ids: ['acme', 'acme-eu'],
      shown: ['acme', 'acme-eu'],
      hidden: [],
    },
    { org_ids: [], shown: ['No organisation IDs'], hidden: [] },
    {
      org_ids: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'],
      shown: ['a1', 'a2', 'a3', '+ 3 more'],
      hidden: ['a4', 'a5', 'a6'],
    },
  ])('shows its organisation IDs $org_ids', ({ org_ids, shown, hidden }) => {
    render(
      <OrganisationCard
        organisation={
          {
            name: 'acme',
            display_name: 'Acme',
            org_ids,
          } as TOrganisationListSummary
        }
      />,
      { wrapper },
    );

    shown.forEach((text) => expect(screen.getByText(text)).toBeVisible());
    hidden.forEach((text) =>
      expect(screen.queryByText(text)).not.toBeInTheDocument(),
    );
  });

  test.each([
    { display_name: 'Acme', enabled: true },
    {
      display_name: `Acme ${'Regional Operations '.repeat(6)}`,
      enabled: false,
    },
  ])(
    'keeps the full name on hover and the Disabled tag beside it ($enabled)',
    ({ display_name, enabled }) => {
      render(
        <OrganisationCard
          organisation={{
            name: 'acme',
            display_name,
            enabled,
            org_ids: [],
            created_at: '',
            updated_at: '',
          }}
        />,
        { wrapper },
      );

      const heading = screen.getByRole('heading', { level: 3 });
      expect(within(heading).getByText(display_name.trim())).toHaveAttribute(
        'title',
        display_name,
      );
      expect(within(heading).queryByText('Disabled') !== null).toBe(!enabled);
    },
  );

  test.each([
    { name: 'acme', display_name: 'Acme', org_ids: ['acme'] },
    { name: 'bare', display_name: 'Bare', org_ids: [] },
    { name: 'default', display_name: 'Default', org_ids: ['default'] },
  ])(
    'lets $name be deleted whatever its name or tenant ids',
    async (organisation) => {
      const { deleteButton } = await openMenu(organisation);

      expect(deleteButton).toBeEnabled();
    },
  );
});
