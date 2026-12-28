import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { ViewDetailsModal } from '.';

it('shows what a mapping reads, a column name or a target', async () => {
  render(
    <ViewDetailsModal
      view={{
        standard: 'ecs',
        include_source_columns: true,
        custom_mappings: {
          'user.name': 'account',
          'event.code': { column: 'event_code', json_path: 'EventID' },
        },
      }}
    />,
  );

  await userEvent.click(screen.getByRole('button', { name: /details/ }));

  expect(await screen.findByText(/user\.name: account/)).toHaveTextContent(
    'event.code: event_code, else _json.EventID',
  );
});
