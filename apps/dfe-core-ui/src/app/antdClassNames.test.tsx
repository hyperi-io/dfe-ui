import { Drawer } from '@/core/components/Drawer';
import { Form } from '@/core/components/Form';
import { Modal } from '@/core/components/Modal';
import { Table } from '@/core/components/Table';
import { render, waitFor } from '@testing-library/react';
import { Input, Layout, Spin, Splitter, Tabs, Tree } from 'antd';
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const SOURCE_ROOT = path.resolve(import.meta.dirname, '..');

/** Every `.ant-` class that shipped styles and handlers select on. */
const selectedClasses = () => {
  const files = fs
    .readdirSync(SOURCE_ROOT, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(tsx?|css)$/.test(file))
    .filter((file) => !/\.test\.|test-utils/.test(file));
  const names = files.flatMap((file) => {
    // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal -- the names come from listing this source tree
    const source = fs.readFileSync(path.join(SOURCE_ROOT, file), 'utf8');
    return [...source.matchAll(/\.(ant-[a-z0-9-]+)/g)].map((match) => match[1]);
  });
  return [...new Set(names)];
};

describe('antd class names', () => {
  // An upgrade that renames one of these drops the style without an error.
  it('are all still drawn by antd', async () => {
    render(
      <>
        <Tabs items={[{ key: 'one', label: 'One', children: 'one' }]} />
        <Table
          columns={[{ title: 'Name', dataIndex: 'name' }]}
          dataSource={[{ id: 'row', name: 'row' }]}
          scroll={{ y: 100 }}
        />
        <Spin>content</Spin>
        <Splitter>
          <Splitter.Panel>left</Splitter.Panel>
          <Splitter.Panel>right</Splitter.Panel>
        </Splitter>
        <Tree
          treeData={[
            { key: 'a', title: 'a', children: [{ key: 'b', title: 'b' }] },
          ]}
        />
        <Layout>
          <Layout.Sider collapsed />
        </Layout>
        <Form>
          <Form.Item
            label="Name"
            required
            tooltip="What it is called"
            validateStatus="error"
            help="Give a name"
          >
            <Input />
          </Form.Item>
        </Form>
        <Drawer open title="Drawer">
          drawer
        </Drawer>
        <Modal open>modal</Modal>
      </>,
    );
    const classes = selectedClasses();

    expect(classes).toContain('ant-tabs-body-holder');
    await waitFor(() => {
      expect(
        classes.filter((name) => !document.querySelector(`.${name}`)),
      ).toEqual([]);
    });
  });
});
