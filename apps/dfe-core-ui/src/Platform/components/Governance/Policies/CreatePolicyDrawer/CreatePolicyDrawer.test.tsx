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
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { CreatePolicyDrawer } from '.';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

describe('CreatePolicyDrawer name', () => {
  test(
    'takes the names the engine takes and refuses the ones it refuses',
    { timeout: NAME_RULE_TEST_TIMEOUT_MS },
    async () => {
      server.use(
        http.get('/api/v1/governance/policies', () =>
          HttpResponse.json({ items: [] }),
        ),
      );
      render(<CreatePolicyDrawer />, { wrapper });
      await userEvent.click(
        await screen.findByRole('button', { name: /Add Policy/ }),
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

describe('CreatePolicyDrawer before it sends', () => {
  const submitWith = async (pattern: string) => {
    const user = userEvent.setup();
    render(<CreatePolicyDrawer />, { wrapper });
    await user.click(await screen.findByRole('button', { name: /Add Policy/ }));
    await user.type(await screen.findByLabelText(/^Name/), 'protect');
    await user.type(screen.getByLabelText(/^Description/), 'Protect it');
    await user.type(screen.getByRole('combobox'), `${pattern}{Enter}`);
    await user.click(screen.getByRole('button', { name: 'Create Policy' }));
  };

  test('says how to write a pattern that is not one', async () => {
    server.use(
      http.get('/api/v1/governance/policies', () =>
        HttpResponse.json({ items: [] }),
      ),
    );
    await submitWith('replicaCount');

    expect(
      await screen.findByText('Write each pattern as class:name:path'),
    ).toBeInTheDocument();
  });

  test('waits for the names in use, which a create would replace', async () => {
    server.use(
      http.get(
        '/api/v1/governance/policies',
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await submitWith('helmvars:*:replicas');

    expect(
      await screen.findByText(
        "The policies there are now couldn't be read",
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });
});
