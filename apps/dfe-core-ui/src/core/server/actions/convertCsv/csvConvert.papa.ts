import { Readable } from 'node:stream';
import Papa from 'papaparse';

/** Sits under Next's 1 MB server action body limit, so this cap's message is the one shown. */
export const MAX_CSV_BYTES = 512 * 1024;

/** A schema is a column list, so a file with more rows than this is not one. */
export const MAX_CSV_ROWS = 1000;

const parseConfig = {
  header: true,
  skipEmptyLines: true,
  delimiter: ',',
  transformHeader: (header: string) => header.trim(),
  transform: (value: string) => value.trim(),
} as const;

const papaInputFromFile = (file: File): File | Readable => {
  if (typeof FileReader !== 'undefined') {
    return file;
  }

  return Readable.fromWeb(
    file.stream() as Parameters<typeof Readable.fromWeb>[0],
  );
};

export const parseCsvToObjects = (
  file: File,
): Promise<Record<string, string>[]> => {
  const input = papaInputFromFile(file);

  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(input, {
      ...parseConfig,
      complete: (results) => {
        const fatalErrors = results.errors;
        if (fatalErrors.length > 0) {
          reject(
            new Error(
              `Unable to parse CSV. ${fatalErrors.map((e) => `[Row${e.row}]-${e.message}`).join('; ')}`,
            ),
          );
          return;
        }
        if (results.data.length > MAX_CSV_ROWS) {
          reject(new Error(`CSV has more than ${MAX_CSV_ROWS} rows.`));
          return;
        }
        resolve(results.data);
      },
      error: (error: Error) => {
        reject(error);
      },
    });
  });
};
