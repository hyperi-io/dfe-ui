import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DORMANT_HINT } from '@/Sources/utils/sourceState';
import { SourceEnabledTag } from './SourceEnabledTag';

const PR = 'https://github.com/acme/deploy/pull/7';
const meWith = (permissions: string[]) =>
  http.get('/api/v1/auth/me', () =>
    HttpResponse.json({ user_id: 'u', roles: [], permissions }),
  );
const server = setupServer(meWith(['*']));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

/** The chip once the reader's role has loaded and made it pressable. */
const chip = (name: string) => screen.findByRole('button', { name });

const clickDisable = async () => {
  const user = userEvent.setup();
  render(<SourceEnabledTag enabled sourceName="okta" />, { wrapper });
  await user.click(await chip('Enabled'));
  await user.click(
    await screen.findByRole('button', { name: 'Disable Source' }),
  );
};

describe('SourceEnabledTag', () => {
  it('keeps the tag as it was and says the change awaits review', async () => {
    server.use(
      http.patch('/api/v1/sources/okta', () =>
        HttpResponse.json({
          source: 'okta',
          current: '1.0.0',
          review_required: true,
          pr_url: PR,
        }),
      ),
    );

    await clickDisable();

    expect(
      await screen.findByText(
        'The change to disable okta is awaiting review. The source stays enabled until it is merged.',
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    expect(screen.getByRole('button', { name: 'Enabled' })).toBeInTheDocument();
  });

  it('closes the menu when the change was applied', async () => {
    server.use(
      http.patch('/api/v1/sources/okta', () =>
        HttpResponse.json({
          source: 'okta',
          current: '1.0.0',
          review_required: false,
        }),
      ),
    );

    await clickDisable();

    await expect(
      screen.findByText(/awaiting review/, {}, { timeout: 1500 }),
    ).rejects.toThrow();
  });
});

describe('SourceEnabledTag lifecycle state', () => {
  it.each([
    {
      case: 'enabled',
      props: { enabled: true, state: 'active' },
      label: 'Enabled',
    },
    {
      case: 'dormant',
      props: { enabled: false, state: 'dormant' },
      label: 'Dormant',
    },
    {
      case: 'disabled',
      props: { enabled: false, state: 'disabled' },
      label: 'Disabled',
    },
    {
      case: 'an engine that sends no state, enabled',
      props: { enabled: true },
      label: 'Enabled',
    },
    {
      case: 'an engine that sends no state, not enabled',
      props: { enabled: false },
      label: 'Disabled',
    },
  ] as const)('names $case as $label', async ({ props, label }) => {
    render(<SourceEnabledTag {...props} sourceName="fortinet" />, { wrapper });

    expect(await chip(label)).toBeInTheDocument();
  });

  it.each([
    { case: 'a role that only reads sources', permissions: ['source:read'] },
    { case: 'an engine-owned source', permissions: ['*'], readOnly: true },
  ])('offers no change to $case', async ({ permissions, readOnly }) => {
    server.use(meWith(permissions));
    render(
      <SourceEnabledTag enabled sourceName="fortinet" readOnly={readOnly} />,
      { wrapper },
    );
    await waitFor(() => expect(useAuthStore.getState().me).not.toBeNull());

    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says what a stored change did not reach', async () => {
    server.use(
      http.patch('/api/v1/sources/okta', () =>
        HttpResponse.json({
          source: 'okta',
          current: '1.0.0',
          apps_sync_error: 'the deploy repo refused the push',
          restart_required: ['kubectl rollout restart deploy/dfe-loader'],
        }),
      ),
    );

    await clickDisable();

    expect(
      await screen.findByText('the deploy repo refused the push'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('kubectl rollout restart deploy/dfe-loader'),
    ).toBeInTheDocument();
  });

  it('keeps the red Disabled colour off a dormant source', async () => {
    render(
      <SourceEnabledTag
        enabled={false}
        state="dormant"
        sourceName="fortinet"
      />,
      { wrapper },
    );

    expect((await chip('Dormant')).className).not.toMatch(
      /border-error|text-error/,
    );
  });

  it('says on hover what dormant means', async () => {
    const user = userEvent.setup();
    render(
      <SourceEnabledTag
        enabled={false}
        state="dormant"
        sourceName="fortinet"
      />,
      { wrapper },
    );

    await user.hover(await chip('Dormant'));

    expect(await screen.findByText(DORMANT_HINT)).toBeInTheDocument();
  });

  it('offers to enable a dormant source', async () => {
    const user = userEvent.setup();
    render(
      <SourceEnabledTag
        enabled={false}
        state="dormant"
        sourceName="fortinet"
      />,
      { wrapper },
    );

    await user.click(await chip('Dormant'));

    expect(
      await screen.findByRole('button', { name: 'Enable Source' }),
    ).toBeInTheDocument();
  });

  it('closes the hint while the menu is open, so it cannot cover Enable Source', async () => {
    const user = userEvent.setup();
    render(
      <SourceEnabledTag
        enabled={false}
        state="dormant"
        sourceName="fortinet"
      />,
      { wrapper },
    );
    const dormant = await chip('Dormant');

    await user.hover(dormant);
    expect(await screen.findByText(DORMANT_HINT)).toBeInTheDocument();
    await user.click(dormant);

    expect(
      await screen.findByRole('button', { name: 'Enable Source' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText(DORMANT_HINT)).not.toBeInTheDocument(),
    );
  });
});
