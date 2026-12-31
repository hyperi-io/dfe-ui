import {
  TSourceListSummary,
  TSourceSummary,
} from '@/core/hooks/useFetchInfiniteFilteredSources/types';
import { render, renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TreeDataNode } from 'antd';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useTransformSourceToTree } from '.';

// CloneSourceDrawer transitively loads AceEditor, which needs a global `ace` ClientContext sets.
vi.mock('@/Sources/components/CloneSourceDrawer', () => ({
  CloneSourceDrawer: () => null,
}));

// DeleteSourceModal reaches RBAC and the API; what is under test is whether the node mounts it.
vi.mock('@/Sources/components/DeleteSourceModal', () => ({
  DeleteSourceModal: ({
    source,
    onSuccess,
  }: {
    source: string;
    onSuccess?: () => void;
  }) => <button aria-label={`Delete ${source}`} onClick={onSuccess} />,
}));

const baseSource = (
  overrides: Partial<TSourceListSummary> & Pick<TSourceListSummary, 'name'>,
): TSourceListSummary => ({
  //@ts-expect-error - name is specified more than once, so this usage will be overwritten.
  name: 'source',
  resource_type: 'custom',
  display_name: 'Source',
  enabled: true,
  current: 'v1',
  deployed_version: 'v1',
  versions: ['v1'],
  updated_at: '',
  has_transform: false,
  has_fetcher: false,
  origin: 'receiver',
  state: 'active',
  current_table_topic_type: 'own',
  ...overrides,
});

const defaultSelection = {
  selectedSourcePath: null as string | null,
  selectedSourceVersion: null as string | null,
  expandTreeNode: vi.fn(),
};

const expectTreeNodeTitle = (
  title: ReactElement | string,
  expectedText: string,
) => {
  const { container } = render(<>{title}</>);
  expect(container).toHaveTextContent(expectedText);
};

/** A source node's title is a render function, unlike a folder node's element. */
const renderSourceNodeTitle = (node: TreeDataNode) => {
  const Title = node.title as () => ReactElement;
  return render(<Title />);
};

describe('useTransformSourceToTree', () => {
  it('returns an empty tree for empty objects', () => {
    const setSelectedSource = vi.fn();
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {},
        setSelectedSource,
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { tree } = result.current;
    expect(tree).toEqual([]);
  });

  it('maps nested children and sources into TreeDataNode keys and hierarchy', () => {
    const setSelectedSource = vi.fn();

    // Version nodes only include entries matching current or deployed_version.
    const source_objects: TSourceSummary = {
      items: [],
      children: {
        azure: {
          items: [],
          children: {
            activity_log: {
              items: [
                baseSource({
                  name: 'azure/activity_log/source1',
                  versions: ['v1', 'v2'],
                  current: 'v2',
                  deployed_version: 'v1',
                }),
              ],
            },
            security_log: {
              items: [
                baseSource({
                  name: 'azure/security_log/source2',
                  current: 'v1',
                  versions: [],
                }),
              ],
            },
          },
        },
      },
    };

    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: source_objects,
        setSelectedSource,
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { tree } = result.current;

    expect(tree).toHaveLength(1);
    expect(tree[0].key).toBe('dir:azure');
    expectTreeNodeTitle(tree[0].title as ReactElement, 'azure');

    const azureChildren = tree[0].children!;
    expect(azureChildren).toHaveLength(2);
    // Sorted alphabetically: activity_log before security_log
    expect(azureChildren[0].key).toBe('dir:azure.activity_log');
    expectTreeNodeTitle(azureChildren[0].title as ReactElement, 'activity_log');
    expect(azureChildren[1].key).toBe('dir:azure.security_log');
    expectTreeNodeTitle(azureChildren[1].title as ReactElement, 'security_log');

    const activityLog = azureChildren[0].children!;
    expect(activityLog).toHaveLength(1);
    expect(activityLog[0].key).toBe('source:azure/activity_log/source1');
    expect(activityLog[0].isLeaf).toBe(false);
    const versionNodes = activityLog[0].children!;
    expect(versionNodes).toHaveLength(2);
    expect(versionNodes[0].key).toBe('source:azure/activity_log/source1@v1');
    expect(versionNodes[1].key).toBe('source:azure/activity_log/source1@v2');

    const securityLeaf = azureChildren[1].children![0];
    expect(securityLeaf.key).toBe('source:azure/security_log/source2');
    expect(securityLeaf.isLeaf).toBe(true);
    expect(securityLeaf.children).toBeUndefined();
  });

  it('lists root-level sources with no children', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [baseSource({ name: 'solo.source', versions: [] })],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { tree } = result.current;

    expect(tree).toHaveLength(1);
    expect(tree[0].key).toBe('source:solo.source');
    expect(tree[0].isLeaf).toBe(true);
  });

  it('uses distinct keys when a root source and folder share the same name', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [baseSource({ name: 'test', versions: ['v1'] })],
          children: {
            test: {
              items: [baseSource({ name: 'test/nested', versions: ['v1'] })],
            },
          },
        },
        selectedSourceName: null,
        setSelectedSource: vi.fn(),
        ...defaultSelection,
      }),
    );

    const keys = result.current.tree.map((node) => node.key);
    expect(keys).toEqual(['source:test', 'dir:test']);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each([
    { selected: 'syslog', cleared: 1 },
    { selected: 'other', cleared: 0 },
  ])(
    'clears the selection $cleared time(s) when syslog is deleted with $selected open',
    async ({ selected, cleared }) => {
      const user = userEvent.setup();
      const setSelectedSource = vi.fn();
      const { result } = renderHook(() =>
        useTransformSourceToTree({
          sourceObjects: {
            items: [baseSource({ name: 'syslog', versions: [] })],
          },
          setSelectedSource,
          selectedSourceName: selected,
          ...defaultSelection,
        }),
      );
      const { getByLabelText } = renderSourceNodeTitle(result.current.tree[0]);

      await user.click(getByLabelText('Delete syslog'));

      expect(setSelectedSource.mock.calls).toEqual(
        Array(cleared).fill([{ source_name: null, source_version: null }]),
      );
    },
  );

  it('offers a delete action on a custom source node', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [baseSource({ name: 'syslog', versions: [] })],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { getByLabelText } = renderSourceNodeTitle(result.current.tree[0]);
    expect(getByLabelText('Delete syslog')).toBeInTheDocument();
  });

  it('offers no delete action on a core source node', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [
            baseSource({
              name: 'main',
              resource_type: 'core',
              versions: [],
            }),
          ],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { queryByLabelText } = renderSourceNodeTitle(result.current.tree[0]);
    expect(queryByLabelText('Delete main')).not.toBeInTheDocument();
  });

  it('tags a source node with its origin', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [baseSource({ name: 'syslog', versions: [] })],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { getByText } = renderSourceNodeTitle(result.current.tree[0]);
    expect(getByText('R')).toBeInTheDocument();
  });

  it('addresses a source row by its full path, which the origin tag does not disturb', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          children: {
            azure: {
              items: [baseSource({ name: 'azure/syslog', versions: [] })],
            },
          },
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { getByTestId, getByText } = renderSourceNodeTitle(
      result.current.tree[0].children![0],
    );
    // The origin mark sits in the row icon, outside this locator, so the path
    // address stays the leaf name alone.
    const row = getByTestId('source-tree-item-azure/syslog');

    expect(row).toHaveTextContent('syslog');
    expect(row).not.toHaveTextContent('R');
    expect(getByText('R')).toBeInTheDocument();
  });

  it('highlights the source row when its deployed version is selected', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [
            baseSource({
              name: 'syslog',
              current: 'v2',
              deployed_version: 'v1',
              versions: ['v1', 'v2'],
            }),
          ],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: 'syslog',
        selectedSourceVersion: 'v1',
        expandTreeNode: vi.fn(),
      }),
    );

    const { container } = renderSourceNodeTitle(result.current.tree[0]);
    expect(container.querySelector('.font-semibold')).toBeInTheDocument();
  });

  it('highlights the main source row when its deployed version is selected', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [
            baseSource({
              name: 'main',
              resource_type: 'core',
              current: 'v2',
              deployed_version: 'v1',
              versions: ['v1', 'v2'],
              origin: null,
            }),
          ],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: 'main',
        selectedSourceVersion: 'v1',
        expandTreeNode: vi.fn(),
      }),
    );

    const { container } = renderSourceNodeTitle(result.current.tree[0]);
    expect(container.querySelector('.font-semibold')).toBeInTheDocument();
  });

  it('shows no origin tag on a source the engine reports no origin for', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [
            baseSource({
              name: 'main',
              resource_type: 'core',
              origin: null,
              versions: [],
            }),
          ],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { container } = renderSourceNodeTitle(result.current.tree[0]);
    expect(container.querySelector('.ant-tag')).not.toBeInTheDocument();
  });

  it('tags a version state rather than letting it truncate to a spinner lookalike', () => {
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: {
          items: [
            baseSource({
              name: 'syslog',
              current: 'v2',
              deployed_version: 'v1',
              versions: ['v1', 'v2'],
            }),
          ],
        },
        setSelectedSource: vi.fn(),
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const versionNodes = result.current.tree[0].children!;
    const { getByText } = render(<>{versionNodes[1].title as ReactElement}</>);
    const workingCopy = getByText('Working Copy');

    expect(workingCopy).toHaveClass('ant-tag');
    expect(workingCopy).not.toHaveClass('truncate');
  });

  it('memoises the tree when sourceObjects and setters are stable', () => {
    const source_objects: TSourceSummary = {
      items: [baseSource({ name: 'a' })],
    };
    const setSelectedSource = vi.fn();
    const expandTreeNode = vi.fn();

    const { result, rerender } = renderHook(
      ({
        source,
        onSelect,
        onExpand,
      }: {
        source: TSourceSummary;
        onSelect: typeof setSelectedSource;
        onExpand: typeof expandTreeNode;
      }) =>
        useTransformSourceToTree({
          sourceObjects: source,
          setSelectedSource: onSelect,
          selectedSourceName: null,
          selectedSourceVersion: null,
          expandTreeNode: onExpand,
        }),
      {
        initialProps: {
          source: source_objects,
          onSelect: setSelectedSource,
          onExpand: expandTreeNode,
        },
      },
    );

    const { tree: firstTree } = result.current;
    rerender({
      source: source_objects,
      onSelect: setSelectedSource,
      onExpand: expandTreeNode,
    });
    expect(result.current.tree).toBe(firstTree);

    const nextObjects: TSourceSummary = {
      items: [baseSource({ name: 'b' })],
    };
    rerender({
      source: nextObjects,
      onSelect: setSelectedSource,
      onExpand: expandTreeNode,
    });
    expect(result.current.tree[0].key).toBe('source:b');
    expect(result.current.tree).not.toEqual(firstTree);
  });

  it.each([
    ['an enabled source', true, 'active', 'pw/demo: source is enabled'],
    ['a disabled source', false, 'disabled', 'pw/demo: source is disabled'],
    ['a dormant source', false, 'dormant', 'pw/demo: source is dormant'],
  ] as const)(
    'names the status button of %s',
    (_case, enabled, state, name) => {
      const { result } = renderHook(() =>
        useTransformSourceToTree({
          sourceObjects: {
            items: [baseSource({ name: 'pw/demo', enabled, state })],
          },
          setSelectedSource: vi.fn(),
          selectedSourceName: null,
          ...defaultSelection,
        }),
      );

      const { getByRole } = renderSourceNodeTitle(result.current.tree[0]);
      expect(getByRole('button', { name })).toBeInTheDocument();
    },
  );

  it('selects the source when its name is clicked, without reaching a row action', async () => {
    const setSelectedSource = vi.fn();
    const { result } = renderHook(() =>
      useTransformSourceToTree({
        sourceObjects: { items: [baseSource({ name: 'pwtestvm' })] },
        setSelectedSource,
        selectedSourceName: null,
        ...defaultSelection,
      }),
    );

    const { getByText, getByRole } = renderSourceNodeTitle(
      result.current.tree[0],
    );
    const user = userEvent.setup();
    await user.click(getByText('pwtestvm'));

    expect(setSelectedSource).toHaveBeenCalledWith({
      source_name: 'pwtestvm',
      source_version: 'v1',
    });
    // The row action is a sibling of the name, not an overlay inside it.
    const name = getByText('pwtestvm');
    expect(
      name.contains(getByRole('button', { name: 'Delete pwtestvm' })),
    ).toBe(false);
    expect(
      getByRole('button', { name: 'Delete pwtestvm' }).closest('.absolute'),
    ).toBeNull();
  });
});
