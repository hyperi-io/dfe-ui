import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TagsBox } from '.';

it('trims what is added and leaves a value it holds as it is', () => {
  const onChange = vi.fn();
  render(
    <TagsBox aria-label="Values" value={[' held ']} onChange={onChange} />,
  );

  fireEvent.change(screen.getByRole('combobox', { name: 'Values' }), {
    target: { value: 'one, two,' },
  });

  expect(onChange.mock.lastCall?.[0]).toEqual([' held ', 'one', 'two']);
});
