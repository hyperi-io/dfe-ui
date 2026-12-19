import { describe, expect, it } from 'vitest';

import {
  reservedSourceNameRule,
  SOURCE_NAME_VALIDATOR,
  sourceNameValidator,
} from './source.validation';

const firstMessage = (value: string) => {
  const result = sourceNameValidator.safeParse(value);
  return result.success ? null : result.error.issues[0]?.message;
};

describe('sourceNameValidator', () => {
  it('accepts a DNS-1123 label that starts with a letter', () => {
    expect(sourceNameValidator.safeParse('aws-cloudtrail').success).toBe(true);
    expect(sourceNameValidator.safeParse('a').success).toBe(true);
    expect(sourceNameValidator.safeParse('cratesaudit2').success).toBe(true);
  });

  it('refuses uppercase, a leading digit and a trailing hyphen', () => {
    expect(firstMessage('AwsCloudtrail')).toBe(
      SOURCE_NAME_VALIDATOR.regexMessage('Source name'),
    );
    expect(firstMessage('1aws')).toBe(
      SOURCE_NAME_VALIDATOR.regexMessage('Source name'),
    );
    expect(firstMessage('aws-')).toBe(
      SOURCE_NAME_VALIDATOR.regexMessage('Source name'),
    );
  });

  it('caps the name at the instance label length', () => {
    expect(sourceNameValidator.safeParse('a'.repeat(40)).success).toBe(true);
    expect(sourceNameValidator.safeParse('a'.repeat(41)).success).toBe(false);
  });

  it('still requires a name', () => {
    expect(firstMessage('')).toBe('Source is required');
  });
});

describe('reservedSourceNameRule', () => {
  const check = (reserved: string[] | undefined, value: unknown) => {
    const { validator } = reservedSourceNameRule(reserved) as {
      validator: (rule: unknown, value: unknown) => Promise<void>;
    };
    return validator({}, value);
  };

  it('refuses a reserved name and says it is a core table name', async () => {
    await expect(check(['dlq', 'main'], 'dlq')).rejects.toThrow(
      'dlq is a core table name. Pick another name.',
    );
    await expect(check(['dlq', 'main'], 'main')).rejects.toThrow(
      'main is a core table name',
    );
  });

  it.each([
    ['a name that is not reserved', ['dlq', 'main'], 'dlqueue'],
    ['a name that only contains a reserved one', ['dlq', 'main'], 'main-2'],
    ['a list that has not loaded', undefined, 'dlq'],
    ['an empty list', [], 'dlq'],
    ['an empty name', ['dlq'], ''],
    ['a missing name', ['dlq'], undefined],
    ['a name that is not text', ['dlq'], 0],
  ])('accepts %s', async (_, reserved, value) => {
    await expect(check(reserved, value)).resolves.toBeUndefined();
  });

  it('matches the whole name, not its case', async () => {
    await expect(check(['dlq'], 'DLQ')).resolves.toBeUndefined();
  });
});
