import { Form } from '@/core/components/Form';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SelectProps } from 'antd';
import { http, HttpResponse } from 'msw';
import type { SetupServer } from 'msw/node';
import type { ComponentType, ReactNode } from 'react';
import { expect } from 'vitest';

const ROW = '.ant-select-item-option';
const offered = () =>
  [...document.querySelectorAll(ROW)].map((row) => row.getAttribute('title'));

/** Picks the first of a select's rows, then searches for the second while the answer is held. */
export const expectNoEarlierRows = async ({
  server,
  wrapper,
  Picker,
  path,
  row,
  typed,
  shown: [first, second],
}: {
  server: SetupServer;
  wrapper: ComponentType<{ children: ReactNode }>;
  Picker: ComponentType<SelectProps>;
  path: string;
  /** The engine's row for a search, or for none. */
  row: (search: string | null) => object;
  typed: string;
  shown: [string, string];
}) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const searched: string[] = [];
  server.use(
    http.get(path, async ({ request }) => {
      const search = new URL(request.url).searchParams.get('search');
      if (search) {
        searched.push(search);
        await held;
      }
      return HttpResponse.json({ items: [row(search)], next_page_token: null });
    }),
  );
  const user = userEvent.setup();
  render(
    <Form>
      <Form.Item name="picked">
        <Picker />
      </Form.Item>
    </Form>,
    { wrapper },
  );
  const box = await screen.findByRole('combobox');
  const chosen = () => box.closest('.ant-select')?.textContent;
  const pick = (title: string) =>
    user.click(
      document.querySelector(`${ROW}[title="${title}"]`) as HTMLElement,
    );
  await waitFor(() => expect(box).toBeEnabled());
  await user.click(box);
  await waitFor(() => expect(offered()).toEqual([first]));
  await pick(first);

  await user.type(box, typed);
  expect(offered()).toEqual([]);
  expect(screen.getByText('Searching...')).toBeInTheDocument();
  await waitFor(() => expect(searched).toContain(typed));
  expect(offered()).toEqual([]);
  await user.keyboard('{Enter}');
  expect(chosen()).toContain(first);
  expect(chosen()).not.toContain(second);

  answer();
  await waitFor(() => expect(offered()).toEqual([second]));
  await pick(second);
  expect(chosen()).toContain(second);
};
