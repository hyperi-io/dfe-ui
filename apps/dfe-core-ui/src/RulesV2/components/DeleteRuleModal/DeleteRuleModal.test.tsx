import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DeleteRuleModal } from '.';

const { wrapper } = buildTestWrapper().withReactQuery();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('DeleteRuleModal', () => {
  it.each([
    { case: 'no count', count: undefined, warning: null },
    { case: 'a count of 0', count: 0, warning: null },
    {
      case: 'a count of 1',
      count: 1,
      warning: '1 hunt is associated with this rule:',
    },
    {
      case: 'a count of 3',
      count: 3,
      warning: '3 hunts are associated with this rule:',
    },
  ])(
    'warns about hunts only above 0, for $case',
    async ({ count, warning }) => {
      const user = userEvent.setup();
      render(
        <DeleteRuleModal
          rule={{ name: 'brute_force' }}
          associatedHuntCount={count}
        />,
        { wrapper },
      );

      await user.click(
        await screen.findByRole('button', { name: 'Delete brute_force' }),
      );
      const dialog = await screen.findByRole('dialog');

      expect(
        within(dialog).getByText('Are you sure you want to delete this rule?'),
      ).toBeInTheDocument();
      if (warning) {
        expect(within(dialog).getByText(warning)).toBeInTheDocument();
      } else {
        expect(
          within(dialog).queryByText(/associated with this rule/),
        ).not.toBeInTheDocument();
      }
    },
  );
});
