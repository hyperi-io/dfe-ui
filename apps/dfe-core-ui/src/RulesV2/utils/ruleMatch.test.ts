import { describe, expect, test } from 'vitest';
import {
  fromApiRootMatch,
  toApiMatch,
  toApiRootMatch,
  type TRuleCondition,
} from './ruleMatch';

describe('toApiMatch', () => {
  test('a condition always sends negate as a boolean', () => {
    expect(
      toApiMatch({ field: 'host', operator: 'equals', value: 'a' }),
    ).toStrictEqual({
      field: 'host',
      operator: 'equals',
      value: 'a',
      negate: false,
    });
  });

  test('a group is all or any, and negate is true only when set', () => {
    expect(
      toApiMatch({
        join: 'any',
        negate: true,
        parts: [{ field: 'host', operator: 'equals', value: 'a' }],
      }),
    ).toStrictEqual({
      negate: true,
      any: [{ field: 'host', operator: 'equals', value: 'a', negate: false }],
    });
  });

  test('a plain group of one condition saves as that condition', () => {
    expect(
      toApiRootMatch({
        join: 'all',
        parts: [{ field: 'host', operator: 'equals', value: 'a' }],
      }),
    ).toStrictEqual({
      field: 'host',
      operator: 'equals',
      value: 'a',
      negate: false,
    });
  });
});

describe('the kind of value each operator takes', () => {
  test.each([
    ['in', 'alice, bob', ['alice', 'bob']],
    ['in', '"CN=x,OU=y", bob', ['CN=x,OU=y', 'bob']],
    ['in', '"bob", eve"', ['"bob"', 'eve"']],
    ['exists', '', undefined],
    ['gte', '500', 500],
    ['gt', '1.5', 1.5],
    ['gt', '1767139200123456789', '1767139200123456789'],
    ['gt', '9'.repeat(309), '9'.repeat(309)],
    ['lt', '2026-01-31', '2026-01-31'],
    ['equals', '200', '200'],
  ] as const)('%s sends %j as %j', (operator, value, sent) => {
    expect(toApiMatch({ field: 'f', operator, value }).value).toStrictEqual(
      sent,
    );
  });

  test('a test left unedited keeps the value it was stored with', () => {
    const stored: TRuleCondition = {
      negate: false,
      all: [
        { negate: false, field: 'status', operator: 'equals', value: 200 },
        { negate: false, field: 'code', operator: 'in', value: [4625, 4771] },
        { negate: false, field: 'cn', operator: 'in', value: ['a, b', 'c'] },
      ],
    };

    expect(toApiRootMatch(fromApiRootMatch(stored))).toStrictEqual(stored);
  });
});

test('adding to a stored list keeps an item that holds a comma', () => {
  const stored = {
    negate: false,
    field: 'cn',
    operator: 'in' as const,
    value: ['a, b', 'say "hi"', 'c'],
  };
  const form = fromApiRootMatch(stored);

  expect(
    toApiRootMatch({ ...form, value: `${form.value}, d` }).value,
  ).toStrictEqual([...stored.value, 'd']);
});

test('a quoted list item keeps its comma when items are added around it', () => {
  const stored = {
    negate: false,
    field: 'user',
    operator: 'in' as const,
    value: ['bob', 'CN=x,OU=y'],
  };
  const form = fromApiRootMatch(stored);

  expect(
    toApiRootMatch({ ...form, value: `${form.value}, eve` }).value,
  ).toStrictEqual([...stored.value, 'eve']);
});

test.each([
  { edit: 'nothing', typed: '200', sent: ['200', 200] },
  { edit: 'the text one', typed: '201', sent: ['201', 200] },
])(
  'tests that read alike keep their own types after editing $edit',
  ({ typed, sent }) => {
    const part = {
      negate: false,
      field: 'status',
      operator: 'equals' as const,
    };
    const form = fromApiRootMatch({
      negate: false,
      any: [
        { ...part, value: '200' },
        { ...part, value: 200 },
      ],
    });
    const [first, second] = form.parts ?? [];

    const saved = toApiRootMatch({
      ...form,
      parts: [{ ...first, value: typed }, second],
    });

    expect(saved.any?.map(({ value }) => value)).toStrictEqual(sent);
  },
);

describe('fromApiRootMatch', () => {
  test('a negated condition opens as a group of one', () => {
    expect(
      fromApiRootMatch({
        field: 'host',
        operator: 'equals',
        value: 'a',
        negate: true,
      }),
    ).toStrictEqual({
      join: 'all',
      parts: [{ field: 'host', operator: 'equals', value: 'a', negate: true }],
    });
  });
});
