import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { nameAfterDelete, useSelectFirstItem } from '.';

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => nav.params,
}));

describe('.useSelectFirstItem', () => {
  it.each([
    { case: 'the URL names none', url: '', first: 'a', selected: ['a'] },
    {
      case: 'the URL is empty-valued',
      url: 'name=',
      first: 'a',
      selected: ['a'],
    },
    { case: 'the URL names one', url: 'name=b', first: 'a', selected: [] },
    { case: 'the list is empty', url: '', first: undefined, selected: [] },
    {
      case: 'another param is set',
      url: 'search=x',
      first: 'a',
      selected: ['a'],
    },
  ])('selects $selected when $case', ({ url, first, selected }) => {
    nav.params = new URLSearchParams(url);
    const select = vi.fn();

    renderHook(() => useSelectFirstItem({ param: 'name', first, select }));

    expect(select.mock.calls.map(([item]) => item)).toEqual(selected);
  });
});

describe('.nameAfterDelete', () => {
  const items = ['a', 'b', 'c'].map((name) => ({ name }));

  it.each([
    { case: 'the first', name: 'a', list: items, next: 'b' },
    { case: 'a middle one', name: 'b', list: items, next: 'c' },
    { case: 'the last', name: 'c', list: items, next: 'b' },
    { case: 'the only one', name: 'a', list: [{ name: 'a' }], next: null },
    { case: 'one already gone', name: 'z', list: items, next: 'a' },
    { case: 'one from an empty list', name: 'a', list: [], next: null },
  ])('after deleting $case it returns $next', ({ name, list, next }) => {
    expect(nameAfterDelete(list, name)).toBe(next);
  });
});
