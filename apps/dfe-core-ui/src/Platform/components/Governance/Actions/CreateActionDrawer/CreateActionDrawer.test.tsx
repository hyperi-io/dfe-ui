import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  expectNameRule,
  NAME_RULE_TEST_TIMEOUT_MS,
} from '@/core/utils/test-utils/expectNameRule';
import { GITOPS_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, test } from 'vitest';
import { CreateActionDrawer } from '.';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

describe('CreateActionDrawer name', () => {
  test(
    'takes the names the engine takes and refuses the ones it refuses',
    { timeout: NAME_RULE_TEST_TIMEOUT_MS },
    async () => {
      server.use(
        http.get('/api/v1/governance/actions', () =>
          HttpResponse.json({ items: [] }),
        ),
      );
      render(<CreateActionDrawer />, { wrapper });
      await userEvent.click(
        await screen.findByRole('button', { name: /Add Action/ }),
      );

      await expectNameRule({
        input: await screen.findByLabelText(/^Name/),
        message: GITOPS_NAME_VALIDATOR.message('Name'),
        accepts: ['protect.prod-1', 'a'.repeat(300)],
        refuses: ['protect prod', 'protect..prod'],
      });
    },
  );
});
