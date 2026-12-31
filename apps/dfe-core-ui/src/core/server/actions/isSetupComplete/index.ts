import { SETUP_COMPLETE_TTL_MS } from '@/core/config/engineTimeout';
import { getSetupStatus } from '@/core/server/actions/getSetupStatus';

declare global {
  var setupCompleteUntil: number | undefined;
}

// One per bundle, so a waiter is rejected with its own bundle's error class.
let asking: Promise<boolean> | null = null;

const askEngine = async (): Promise<boolean> => {
  // A failed ask drops the held "yes", so no page reads the engine as set up.
  const { initial_setup } = await getSetupStatus().catch((error: unknown) => {
    globalThis.setupCompleteUntil = 0;
    throw error;
  });
  // The proxy and the pages are built apart, so only globalThis is common to both.
  globalThis.setupCompleteUntil = initial_setup.complete
    ? performance.now() + SETUP_COMPLETE_TTL_MS
    : 0;
  return initial_setup.complete;
};

/**
 * Whether initial setup is finished. Only "yes" is remembered, so an unfinished
 * or silent engine is asked every time. `fresh` asks even while "yes" is held.
 */
export const isSetupComplete = async ({
  fresh = false,
} = {}): Promise<boolean> => {
  if (!fresh && performance.now() < (globalThis.setupCompleteUntil ?? 0)) {
    return true;
  }
  asking ??= askEngine().finally(() => {
    asking = null;
  });
  return asking;
};

export const forgetSetupComplete = (): void => {
  globalThis.setupCompleteUntil = 0;
  asking = null;
};
