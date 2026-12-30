import { TAppFileSet } from '@/core/hooks/apps/instances/useFetchApps/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { problem } from '@/core/utils/test-utils/problem';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AppFileSets } from '.';
import { server } from './AppFileSets.mocks';

// Ace needs a real browser; the file-set behaviour under test does not.
vi.mock('@/core/components/AceEditor/AnnotatedAceEditor', () => ({
  AnnotatedAceEditor: ({
    value,
    onChange,
  }: {
    value?: string;
    onChange?: (next: string) => void;
  }) => (
    <textarea
      aria-label="editor"
      value={value ?? ''}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App component={false}>{children}</App>);

const transforms: TAppFileSet = {
  name: 'transforms',
  language: 'vrl',
  suffixes: ['.vrl'],
  reload: 'roll',
  directory_setting: 'config.transforms.dir',
};

const enrichment: TAppFileSet = {
  name: 'enrichment',
  language: 'data',
  suffixes: ['.csv', '.json'],
  reload: 'roll',
  directory_setting: '',
};

const renderSets = (fileSets: TAppFileSet[]) =>
  render(
    <AppFileSets
      service="dfe-transform-vrl"
      instance="syslog"
      fileSets={fileSets}
    />,
    { wrapper },
  );

describe('AppFileSets', () => {
  it('renders no editor at all for an app that declares no file sets', () => {
    const { container } = renderSets([]);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders one tab per declared set, named by the manifest', async () => {
    renderSets([transforms, enrichment]);

    expect(
      await screen.findByRole('tab', { name: 'transforms' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'enrichment' })).toBeInTheDocument();
  });

  it('skips the tab strip when there is only one set', async () => {
    renderSets([transforms]);

    expect(await screen.findByText('000_parse.vrl')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('states the directory and accepted extensions from the manifest', async () => {
    renderSets([transforms]);

    expect(
      await screen.findByText('Read from config.transforms.dir. Accepts .vrl.'),
    ).toBeInTheDocument();
  });

  it('shows where a linked file came from', async () => {
    renderSets([transforms]);

    expect(await screen.findByText('syslog-parse@stable')).toBeInTheDocument();
  });

  // The engine answers a commit or a delete made against a revision the repo
  // has moved past with a 409 conflict. Both offer the re-read and keep the draft.
  it.each([
    ['commit', 'Commit file', 'put'],
    ['delete', 'Delete', 'delete'],
  ] as const)(
    'offers the re-read after a stale %s and keeps the draft',
    async (_write, button, method) => {
      const user = userEvent.setup();
      const FILE =
        '/api/v1/apps/dfe-transform-vrl/syslog/files/transforms/000_parse.vrl';
      let reads = 0;
      server.use(
        http.get(FILE, () => {
          reads += 1;
          return HttpResponse.json({
            name: '000_parse.vrl',
            language: 'vrl',
            size_bytes: 42,
            content: '. = parse_json!(.message)',
          });
        }),
        http[method](FILE, () =>
          HttpResponse.json(
            problem(409, 'conflict', 'base revision is stale', {
              current: 'aaaaaaa1111',
              head: 'bbbbbbb2222',
            }),
            { status: 409 },
          ),
        ),
      );

      renderSets([transforms]);
      await user.click(
        await screen.findByRole('button', { name: /000_parse/ }),
      );
      await user.type(await screen.findByLabelText('editor'), ' # mine');
      await user.click(screen.getByRole('button', { name: button }));

      expect(
        await screen.findByText('Someone else changed this first'),
      ).toBeInTheDocument();
      const before = reads;
      await user.click(screen.getByRole('button', { name: 'Reload latest' }));
      await waitFor(() => expect(reads).toBeGreaterThan(before));
      await waitFor(() =>
        expect(
          screen.queryByText('Someone else changed this first'),
        ).not.toBeInTheDocument(),
      );
      expect(screen.getByLabelText('editor')).toHaveValue(
        '. = parse_json!(.message) # mine',
      );
    },
  );
});

describe('an app file write held for review', () => {
  const FILES = '/api/v1/apps/dfe-transform-vrl/syslog/files/transforms';
  const held = {
    changed: true,
    restart_required: [],
    review_required: true,
    pr_url: 'https://github.com/acme/deploy/pull/7',
  };

  it.each([
    {
      write: 'delete',
      presses: [/000_parse/, 'Delete'],
      title: 'syslog/000_parse.vrl is waiting for review',
      detail:
        'The delete is saved for review. The app keeps the file until a reviewer accepts it.',
    },
    {
      write: 'relink',
      presses: ['Relink all'],
      title: 'syslog/transforms is waiting for review',
      detail:
        'The relink is saved for review. The app keeps its files as they were until a reviewer accepts it.',
    },
  ])('says a $write is waiting', async ({ presses, title, detail }) => {
    const user = userEvent.setup();
    server.use(
      http.get(`${FILES}/000_parse.vrl`, () =>
        HttpResponse.json({
          name: '000_parse.vrl',
          language: 'vrl',
          size_bytes: 42,
          content: '. = parse_json!(.message)',
        }),
      ),
      http.delete(`${FILES}/000_parse.vrl`, () => HttpResponse.json(held)),
      http.post(`${FILES}/relink`, () => HttpResponse.json(held)),
    );
    renderSets([transforms]);

    for (const name of presses) {
      await user.click(await screen.findByRole('button', { name }));
    }

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(detail)).toBeInTheDocument();
  });
});
