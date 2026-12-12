import Papa from 'papaparse';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MAX_CSV_ROWS, parseCsvToObjects } from './csvConvert.papa';

type MockFileParseConfig = Papa.ParseLocalConfig<Record<string, string>, File>;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseCsvToObjects', () => {
  test('parses header row into trimmed object keys and values', async () => {
    const file = new File([' id , name \n 1 , Alice '], 'data.csv', {
      type: 'text/csv',
    });

    await expect(parseCsvToObjects(file)).resolves.toEqual([
      { id: '1', name: 'Alice' },
    ]);
  });

  test('skips empty lines', async () => {
    const file = new File(['a,b\n\n1,2\n'], 'data.csv', { type: 'text/csv' });

    await expect(parseCsvToObjects(file)).resolves.toEqual([
      { a: '1', b: '2' },
    ]);
  });

  test('rejects when Papa reports row errors in complete', async () => {
    vi.spyOn(Papa, 'parse').mockImplementation(((
      _input: File | string,
      config?: MockFileParseConfig,
    ) => {
      config?.complete?.(
        {
          data: [],
          errors: [
            {
              type: 'Quotes',
              code: 'MissingQuotes',
              message: 'Unclosed quote',
              row: 2,
            },
          ],
          meta: {} as Papa.ParseMeta,
        },
        _input as File,
      );
    }) as typeof Papa.parse);

    const file = new File(['x'], 'data.csv', { type: 'text/csv' });

    await expect(parseCsvToObjects(file)).rejects.toThrow(
      'Unable to parse CSV. [Row2]-Unclosed quote',
    );
  });

  test('rejects when Papa invokes the error callback', async () => {
    vi.spyOn(Papa, 'parse').mockImplementation(((
      _input: File | string,
      config?: MockFileParseConfig,
    ) => {
      config?.error?.(new Error('stream read failed'), _input as File);
    }) as typeof Papa.parse);

    const file = new File(['x'], 'data.csv', { type: 'text/csv' });

    await expect(parseCsvToObjects(file)).rejects.toThrow('stream read failed');
  });

  test('propagates synchronous failures from Papa.parse', async () => {
    vi.spyOn(Papa, 'parse').mockImplementation((() => {
      throw new Error('internal parse failure');
    }) as typeof Papa.parse);

    const file = new File(['x'], 'data.csv', { type: 'text/csv' });

    await expect(parseCsvToObjects(file)).rejects.toThrow(
      'internal parse failure',
    );
  });

  describe('row cap', () => {
    const csvWithRows = (rows: number, separator: string) =>
      ['id', ...Array.from({ length: rows }, (_, i) => `${i}`)].join(separator);

    test.each([
      ['at the cap', MAX_CSV_ROWS, '\n', true],
      ['one row over the cap', MAX_CSV_ROWS + 1, '\n', false],
      ['at the cap with blank lines', MAX_CSV_ROWS, '\n\n', true],
      ['over the cap with blank lines', MAX_CSV_ROWS + 500, '\n\n', false],
    ])('%s', async (_, rows, separator, accepted) => {
      const file = new File([csvWithRows(rows, separator)], 'data.csv', {
        type: 'text/csv',
      });

      if (accepted) {
        await expect(parseCsvToObjects(file)).resolves.toHaveLength(rows);
        return;
      }
      await expect(parseCsvToObjects(file)).rejects.toThrow(
        `CSV has more than ${MAX_CSV_ROWS} rows.`,
      );
    });
  });

  describe('cell content', () => {
    test.each([
      [
        'a UTF-8 byte order mark on the header',
        '\uFEFFid,name\n1,Alice',
        [{ id: '1', name: 'Alice' }],
      ],
      [
        'a NUL byte inside a value',
        'id,name\n1,A\u0000B',
        [{ id: '1', name: 'A\u0000B' }],
      ],
      [
        'a duplicate header, renamed a_1 so both values survive',
        'a,a\n1,2',
        [{ a: '1', a_1: '2' }],
      ],
      [
        'formula prefixes, kept as plain strings',
        'a,b,c\n=1+1,+2,@x',
        [{ a: '=1+1', b: '+2', c: '@x' }],
      ],
    ])('%s', async (_, text, expected) => {
      const file = new File([text], 'data.csv', { type: 'text/csv' });

      await expect(parseCsvToObjects(file)).resolves.toEqual(expected);
    });
  });
});
