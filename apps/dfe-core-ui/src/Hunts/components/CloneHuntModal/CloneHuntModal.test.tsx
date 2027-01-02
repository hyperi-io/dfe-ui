import {
  ADMIN_MOCKED_RESPONSE,
  server,
} from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  expectNameRule,
  NAME_RULE_TEST_TIMEOUT_MS,
} from '@/core/utils/test-utils/expectNameRule';
import { RULE_HUNT_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { CloneHuntModal } from '.';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// jsdom ends no transition, and a closed dialog is torn down when one ends.
const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => (
    <ConfigProvider theme={{ token: { motion: false } }}>
      {children}
    </ConfigProvider>
  ));

const hunt: THuntDetailResponse = {
  name: 'windows_audit',
  display_name: 'Windows audit',
  cron: '*/5 * * * *',
  log_buffer: 60,
  global_target_table_name: 'alerts',
  global_source_table_name: 'windows_audit',
  customers: ['acme'],
  rules: [{ rule_name: 'brute_force', fault: '' }],
  enabled: true,
  auto_disabled_reason: '',
  error: '',
};

const openClone = async (source: THuntDetailResponse) => {
  render(<CloneHuntModal hunt={source} />, { wrapper });
  await userEvent.click(
    await screen.findByRole('button', { name: 'Clone Windows audit' }),
  );
  return screen.findByLabelText(/^Name/);
};

describe('CloneHuntModal name', () => {
  test(
    'takes the names the engine takes and refuses the ones it refuses',
    { timeout: NAME_RULE_TEST_TIMEOUT_MS },
    async () => {
      await expectNameRule({
        input: await openClone(hunt),
        message: RULE_HUNT_NAME_VALIDATOR.message('Name'),
        accepts: ['windows-audit_copy', '-leading', 'a'.repeat(128)],
        refuses: ['windows.audit', '.leading', 'a'.repeat(129)],
      });
    },
  );

  test.each([
    ['a 128-character name', 'a'.repeat(128), `${'a'.repeat(123)}_copy`],
    [
      'a name the create endpoint refuses',
      'imported.hunt',
      'imported_hunt_copy',
    ],
  ])(
    'offers a copy name the engine takes for %s, and sends it',
    async (_label, name, copy) => {
      let sent: unknown;
      server.use(
        http.post(
          API_CONFIG_MOCKS.hunts.default.mockedUrl,
          async ({ request }) => {
            sent = await request.json();
            return HttpResponse.json({ ...hunt, name: copy });
          },
        ),
      );

      const input = await openClone({ ...hunt, name });

      expect(input).toHaveValue(copy);
      await userEvent.click(screen.getByRole('button', { name: 'Clone' }));
      await waitFor(() => expect(sent).toMatchObject({ name: copy }));
    },
  );
});

describe('CloneHuntModal', () => {
  test.each([
    { held: ['hunt:read', 'hunt:write'], offered: true },
    { held: ['hunt:read', 'rule:write'], offered: false },
  ])('offers Clone to $held: $offered', async ({ held, offered }) => {
    server.use(
      API_CONFIG_MOCKS.auth.me.get.success({
        mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions: held },
      }),
    );
    render(<CloneHuntModal hunt={hunt} />, { wrapper });

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Clone Windows audit' }),
      ).toHaveProperty('disabled', !offered),
    );
  });

  test('copies every setting the create takes, and names the overrides it cannot', async () => {
    let sent: unknown;
    server.use(
      http.post(
        API_CONFIG_MOCKS.hunts.default.mockedUrl,
        async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json(hunt);
        },
      ),
    );
    const settings = {
      checkpoint_timestamp_field: '_timestamp_load',
      scheduling_mode: 'auto_level',
      min_interval_seconds: 90,
      explain_queries: true,
    };

    await openClone({
      ...hunt,
      ...settings,
      rules: [
        { rule_name: 'brute_force', source: 'auth_events', fault: '' },
        {
          rule_name: 'port_scan',
          display_name: 'Port scan',
          target_table_name: 'scans',
          fault: '',
        },
      ],
    });

    expect(
      screen.getByText(/without their own source.*: brute_force, Port scan\./),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clone' }));
    await waitFor(() => expect(sent).toMatchObject(settings));
  });

  test('opens on the next hunt without the last one\u2019s name or refusal', async () => {
    server.use(
      http.post(API_CONFIG_MOCKS.hunts.default.mockedUrl, () =>
        HttpResponse.json({ detail: 'name taken' }, { status: 409 }),
      ),
    );
    const { rerender } = render(<CloneHuntModal hunt={hunt} />, { wrapper });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Clone Windows audit' }),
    );
    await userEvent.type(await screen.findByLabelText(/^Name/), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Clone' }));
    expect(await screen.findByText(/name taken/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    rerender(
      <CloneHuntModal
        hunt={{ ...hunt, name: 'dns_audit', display_name: 'DNS audit' }}
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Clone DNS audit' }),
    );

    expect(await screen.findByLabelText(/^Name/)).toHaveValue('dns_audit_copy');
    expect(screen.queryByText(/name taken/)).toBeNull();
  });
});
