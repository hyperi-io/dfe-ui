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
      // Deleting an edited file is confirmed first.
      if (method === 'delete') {
        await user.click(
          await screen.findByRole('button', { name: 'Delete file' }),
        );
      }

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
      const button = await screen.findByRole('button', { name });
      await waitFor(() => expect(button).toBeEnabled());
      await user.click(button);
    }

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(detail)).toBeInTheDocument();
  });
});

describe('an app file write that is not safe to send or to lose', () => {
  const FILES = '/api/v1/apps/dfe-transform-vrl/syslog/files/transforms';
  const FILE = `${FILES}/000_parse.vrl`;
  const RESTART = 'kubectl rollout restart deploy/vrl';
  const failing = (detail: string) => () =>
    HttpResponse.json(problem(500, 'internal', detail), { status: 500 });
  const readable = http.get(FILE, () =>
    HttpResponse.json({
      name: '000_parse.vrl',
      language: 'vrl',
      size_bytes: 6,
      content: '. = 1',
    }),
  );

  type Step = string | RegExp | { into: string; text: string };

  it('drops a dry run answer once the text is edited', async () => {
    server.use(
      readable,
      http.post(`${FILES}/000_parse.vrl/dry-run`, failing('bad program')),
      http.post(`${FILES}/dry-run`, failing('bad program')),
    );
    const user = userEvent.setup();
    renderSets([transforms]);
    await user.click(await screen.findByRole('button', { name: /000_parse/ }));
    await user.click(screen.getByRole('button', { name: /Dry run/ }));
    expect(await screen.findByText('bad program')).toBeInTheDocument();

    await user.type(screen.getByLabelText('editor'), ' # a');

    expect(screen.queryByText('bad program')).not.toBeInTheDocument();
  });

  it.each<{
    fault: string;
    handlers: Parameters<typeof server.use>;
    steps: Step[];
    shows?: string;
    disabled?: string[];
  }>([
    {
      fault: 'a relink failed',
      handlers: [
        http.post(`${FILES}/relink`, failing('library is unreachable')),
      ],
      steps: ['Relink all'],
      shows: 'library is unreachable',
    },
    {
      fault: 'a relink is refused for a stale revision',
      handlers: [
        http.post(`${FILES}/relink`, () =>
          HttpResponse.json(
            problem(409, 'conflict', 'the set has moved on', {
              current: 'aaaaaaa1111',
              head: 'bbbbbbb2222',
            }),
            { status: 409 },
          ),
        ),
      ],
      steps: ['Relink all'],
      shows: 'the set has moved on',
    },
    {
      fault: 'a delete would drop an unsaved draft',
      handlers: [readable],
      steps: [/000_parse/, { into: 'editor', text: ' # a' }, 'Delete'],
      shows: 'Delete 000_parse.vrl?',
    },
    {
      fault: 'only a new filename is typed',
      handlers: [readable],
      steps: [
        /New file/,
        { into: 'New filename', text: 'draft.vrl' },
        /000_parse/,
      ],
      shows: 'Discard unsaved changes?',
    },
    {
      fault: 'a delete needs a restart',
      handlers: [
        readable,
        http.delete(FILE, () =>
          HttpResponse.json({ changed: true, restart_required: [RESTART] }),
        ),
      ],
      steps: [/000_parse/, 'Delete'],
      shows: RESTART,
    },
    {
      fault: 'the file was never read',
      handlers: [http.get(FILE, failing('git is down'))],
      steps: [/000_parse/],
      shows: 'git is down',
      disabled: ['Commit file', 'Delete'],
    },
    {
      fault: 'the library links were not read',
      handlers: [http.get(`${FILES}/links`, failing('no links'))],
      steps: [],
      shows: 'Could not read the library links, so none are marked',
    },
    {
      fault: 'a commit is waiting for review',
      handlers: [
        readable,
        http.put(FILE, () =>
          HttpResponse.json({
            changed: true,
            restart_required: [],
            review_required: true,
          }),
        ),
      ],
      steps: [/000_parse/, { into: 'editor', text: ' # a' }, 'Commit file'],
      disabled: ['Commit file'],
    },
    {
      fault: 'another file would replace an unsaved draft',
      handlers: [readable],
      steps: [/000_parse/, { into: 'editor', text: ' # a' }, /New file/],
      shows: 'Discard unsaved changes?',
    },
    {
      fault: 'a new file takes the name of another',
      handlers: [],
      steps: [/New file/, { into: 'New filename', text: '000_parse.vrl' }],
      shows:
        '000_parse.vrl already exists. Open it from the list to change it.',
      disabled: ['Commit file'],
    },
  ])('holds back when $fault', async ({ handlers, steps, shows, disabled }) => {
    server.use(...handlers);
    const user = userEvent.setup();
    renderSets([transforms]);
    await screen.findByText('000_parse.vrl');

    for (const step of steps) {
      if (typeof step === 'string' || step instanceof RegExp) {
        await user.click(await screen.findByRole('button', { name: step }));
      } else {
        await user.type(await screen.findByLabelText(step.into), step.text);
      }
    }

    if (shows) {
      expect((await screen.findAllByText(shows))[0]).toBeInTheDocument();
    }
    for (const name of disabled ?? []) {
      await waitFor(() =>
        expect(screen.getByRole('button', { name })).toBeDisabled(),
      );
    }
  });
});
