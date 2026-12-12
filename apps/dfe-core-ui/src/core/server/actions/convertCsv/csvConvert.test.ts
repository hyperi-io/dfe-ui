import Papa from 'papaparse';
import { getServerSession } from 'next-auth';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { convertCsv } from './index';
import { MAX_CSV_BYTES } from './csvConvert.papa';

const signedIn = {
  user: { name: 'admin', accessToken: 'valid-token' },
  expires: '2099-12-31',
};

beforeEach(() => {
  vi.mocked(getServerSession).mockResolvedValue(signedIn);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('convertCsv', () => {
  const refused = (message: string) => ({ ok: false, message });
  const accepted = (rows: Record<string, string>[]) => ({ ok: true, rows });
  const csvWithRows = (rows: number) =>
    ['id', ...Array.from({ length: rows }, (_, i) => `${i}`)].join('\n');

  test.each([
    ['no session', null],
    ['a session with no engine token', { ...signedIn, user: { name: 'x' } }],
    [
      'an expired session',
      { ...signedIn, error: 'AccessTokenExpired' as const },
    ],
  ])('refuses a call with %s before reading the file', async (_, session) => {
    vi.mocked(getServerSession).mockResolvedValue(session);
    const f = new File(['id\n1'], 'data.csv', { type: 'text/csv' });
    await expect(convertCsv(f)).resolves.toEqual(
      refused('Sign in to upload a schema.'),
    );
  });

  test.each([
    ['a missing file', undefined, accepted([])],
    [
      'a value that is not a File',
      new Blob(['a']),
      refused('File is not a File'),
    ],
    [
      'a file not recognised as CSV',
      new File(['x'], 'notes.txt', { type: 'text/plain' }),
      refused('Upload must be a CSV file (text/csv or a .csv filename).'),
    ],
    [
      'empty file content',
      new File([''], 'data.csv', { type: 'text/csv' }),
      accepted([]),
    ],
    [
      'whitespace-only content',
      new File(['   \n  '], 'data.csv', { type: 'text/csv' }),
      accepted([]),
    ],
    [
      'a CSV with two rows',
      new File(['id,name\n1,Alice\n2,Bob'], 'data.csv', { type: 'text/csv' }),
      accepted([
        { id: '1', name: 'Alice' },
        { id: '2', name: 'Bob' },
      ]),
    ],
    [
      'a .csv filename with no MIME type',
      new File(['k,v\na,b'], 'export.csv', { type: '' }),
      accepted([{ k: 'a', v: 'b' }]),
    ],
    [
      'a CSV past the row cap',
      new File([csvWithRows(1001)], 'data.csv', { type: 'text/csv' }),
      refused('CSV has more than 1000 rows.'),
    ],
  ])('returns the result for %s', async (_, file, expected) => {
    await expect(convertCsv(file as unknown as File)).resolves.toEqual(
      expected,
    );
  });

  describe('byte cap', () => {
    const header = 'id\n';
    const atCap = `${header}${'x'.repeat(MAX_CSV_BYTES - header.length)}`;

    test.each([
      ['at the cap', atCap, true],
      ['one byte over the cap', `${atCap}x`, false],
    ])('%s', async (_, content, withinCap) => {
      const parse = vi.spyOn(Papa, 'parse');
      const f = new File([content], 'data.csv', { type: 'text/csv' });
      const result = await convertCsv(f);

      if (withinCap) {
        expect(result).toEqual(accepted([{ id: atCap.slice(header.length) }]));
        return;
      }
      expect(result).toEqual(refused('CSV upload is larger than 512 KiB.'));
      expect(parse).not.toHaveBeenCalled();
    });
  });
});
