'use server';

import { authOptions } from '@/core/config/auth';
import { isAppShellSession } from '@/core/config/authSession';
import { getServerSession } from 'next-auth';
import { isCsvFile } from './csvConvert.helpers';
import { MAX_CSV_BYTES, parseCsvToObjects } from './csvConvert.papa';

export interface CsvRow {
  [key: string]: string | boolean | string[];
}

/** A production build replaces a thrown action error's message, so expected failures are returned. */
export type ConvertCsvResult =
  { ok: true; rows: CsvRow[] } | { ok: false; message: string };

const refuse = (message: string): ConvertCsvResult => ({ ok: false, message });

// A server action is reachable by a POST to any page, the self-guarded sign-in pages too, so it checks the session itself.
export const convertCsv = async (file: File): Promise<ConvertCsvResult> => {
  if (!isAppShellSession(await getServerSession(authOptions))) {
    return refuse('Sign in to upload a schema.');
  }

  if (!file) {
    return { ok: true, rows: [] };
  }

  if (!(file instanceof File)) {
    return refuse('File is not a File');
  }

  if (!isCsvFile(file)) {
    return refuse('Upload must be a CSV file (text/csv or a .csv filename).');
  }

  if (file.size > MAX_CSV_BYTES) {
    return refuse(`CSV upload is larger than ${MAX_CSV_BYTES / 1024} KiB.`);
  }

  try {
    return { ok: true, rows: await parseCsvToObjects(file) };
  } catch (error: unknown) {
    return refuse(
      error instanceof Error ? error.message : 'Could not convert CSV',
    );
  }
};
