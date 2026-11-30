import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import {
  ADMIN_MOCKED_RESPONSE,
  server,
} from '@/core/components/RbacProtected/hooks/hooks.mocks';
import type { THuntListItem } from '@/core/hooks/useFetchInfiniteFilteredHunts/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HuntBanner } from '.';

const RULE = 'acme/login failed';
const RULE_HUNTS = `/hunts?rule=${encodeURIComponent(RULE)}`;

const hunt = (name: string): THuntListItem => ({
  display_name: name,
  name,
  source_table: 'events',
  target_table: 'alerts',
  customer: 'acme',
  cron: '0 * * * *',
  rules: [RULE],
  running: false,
  too_aggressive: false,
  run_requested: false,
  enabled: true,
  auto_disabled_at: null,
  auto_disabled_reason: '',
  error: '',
});

const listed = (names: string[], totalSize = names.length) =>
  API_CONFIG_MOCKS.hunts.default.get.success({
    mockedResponse: {
      items: names.map(hunt),
      total_size: totalSize,
      next_page_token: null,
    },
  });

const denyHuntRead = () =>
  server.use(
    API_CONFIG_MOCKS.auth.me.get.success({
      mockedResponse: {
        ...ADMIN_MOCKED_RESPONSE,
        permissions: ['rule:read'],
      },
    }),
  );

const { wrapper } = buildTestWrapper().withReactQuery();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('HuntBanner', () => {
  describe('when the user can read hunts', () => {
    it('shows a loading state until the associated hunts return', async () => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get(API_CONFIG_MOCKS.hunts.default.mockedUrl, async () => {
          await gate;
          return HttpResponse.json({
            items: [],
            total_size: 0,
            next_page_token: null,
          });
        }),
      );

      render(<HuntBanner ruleName={RULE} associatedHuntCount={4} />, {
        wrapper,
      });

      expect(await screen.findByText('Loading hunts')).toBeInTheDocument();

      release();

      expect(
        await screen.findByText('No hunts associated with this rule'),
      ).toBeInTheDocument();
    });

    it('shows the error from a failed hunt list', async () => {
      server.use(
        API_CONFIG_MOCKS.hunts.default.get.error({
          mockedResponse: {
            type: 'about:blank',
            title: 'Unprocessable Content',
            status: 422,
            detail: 'Hunts could not be listed',
            code: 'validation_error',
            errors: [],
          },
        }),
      );

      render(<HuntBanner ruleName={RULE} associatedHuntCount={2} />, {
        wrapper,
      });

      expect(
        await screen.findByText('Error fetching associated hunts'),
      ).toBeInTheDocument();
      expect(screen.getByText('Hunts could not be listed')).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: 'View associated hunts' }),
      ).not.toBeInTheDocument();
    });

    it.each([
      {
        case: 'none',
        names: [] as string[],
        title: 'No hunts associated with this rule',
        description: 'This rule is not associated with any hunts.',
        link: false,
      },
      {
        case: 'one',
        names: ['windows_audit'],
        title: '1 hunt is associated with this rule:',
        description: 'windows_audit',
        link: true,
      },
      {
        case: 'two',
        names: ['windows_audit', 'dns_audit'],
        title: '2 hunts are associated with this rule:',
        description: 'windows_audit, dns_audit',
        link: true,
      },
      {
        case: 'ten',
        names: Array.from({ length: 10 }, (_, index) => `hunt_${index}`),
        title: '10 hunts are associated with this rule:',
        description: Array.from(
          { length: 10 },
          (_, index) => `hunt_${index}`,
        ).join(', '),
        link: true,
      },
    ])(
      'lists $case associated hunt(s) from the hunt API',
      async ({ names, title, description, link }) => {
        server.use(listed(names));

        render(<HuntBanner ruleName={RULE} associatedHuntCount={99} />, {
          wrapper,
        });

        expect(await screen.findByText(title)).toBeInTheDocument();
        expect(screen.getByText(description)).toBeInTheDocument();
        if (link) {
          expect(
            screen.getByRole('link', { name: 'View associated hunts' }),
          ).toHaveAttribute('href', RULE_HUNTS);
        } else {
          expect(
            screen.queryByRole('link', { name: 'View associated hunts' }),
          ).not.toBeInTheDocument();
        }
      },
    );

    it('names the first ten hunts and counts the rest', async () => {
      const names = Array.from({ length: 11 }, (_, index) => `hunt_${index}`);
      server.use(listed(names));

      render(<HuntBanner ruleName={RULE} associatedHuntCount={0} />, {
        wrapper,
      });

      expect(
        await screen.findByText('11 hunts are associated with this rule:'),
      ).toBeInTheDocument();
      expect(
        screen.getByText(`${names.slice(0, 10).join(', ')} and 1 more`),
      ).toBeInTheDocument();
    });

    it('opens the filtered hunt list in a new tab', async () => {
      server.use(listed(['windows_audit']));

      render(<HuntBanner ruleName={RULE} associatedHuntCount={1} />, {
        wrapper,
      });

      const link = await screen.findByRole('link', {
        name: 'View associated hunts',
      });
      expect(link).toHaveAttribute('href', RULE_HUNTS);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('does not request hunts when the rule has no name', async () => {
      render(<HuntBanner ruleName="" associatedHuntCount={3} />, { wrapper });

      expect(
        await screen.findByText('No hunts associated with this rule'),
      ).toBeInTheDocument();
    });
  });

  describe('when the user cannot read hunts', () => {
    it.each([
      {
        case: 'none',
        count: 0,
        title: 'No hunts associated with this rule',
        link: false,
      },
      {
        case: 'one',
        count: 1,
        title: '1 hunt is associated with this rule',
        link: true,
      },
      {
        case: 'many',
        count: 3,
        title: '3 hunts are associated with this rule',
        link: true,
      },
    ])(
      'uses the rule count for $case associated hunt(s)',
      async ({ count, title, link }) => {
        denyHuntRead();

        render(<HuntBanner ruleName={RULE} associatedHuntCount={count} />, {
          wrapper,
        });

        expect(await screen.findByText(title)).toBeInTheDocument();
        if (count === 0) {
          expect(
            screen.getByText('This rule is not associated with any hunts.'),
          ).toBeInTheDocument();
        }
        if (link) {
          expect(
            screen.getByRole('link', { name: 'View associated hunts' }),
          ).toHaveAttribute('href', RULE_HUNTS);
        } else {
          expect(
            screen.queryByRole('link', { name: 'View associated hunts' }),
          ).not.toBeInTheDocument();
        }
      },
    );

    it('does not list hunt names from the hunt API', async () => {
      denyHuntRead();
      server.use(listed(['windows_audit', 'dns_audit']));

      render(<HuntBanner ruleName={RULE} associatedHuntCount={2} />, {
        wrapper,
      });

      expect(
        await screen.findByText('2 hunts are associated with this rule'),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText('Loading hunts')).not.toBeInTheDocument();
      });
      expect(
        screen.queryByText('windows_audit, dns_audit'),
      ).not.toBeInTheDocument();
    });
  });
});
