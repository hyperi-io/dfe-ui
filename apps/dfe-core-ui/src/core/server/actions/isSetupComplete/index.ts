import { SETUP_COMPLETE_TTL_MS } from '@/core/config/engineTimeout';
import { getSetupStatus } from '@/core/server/actions/getSetupStatus';

declare global {
  var setupCompleteUntil: number | undefined;
  var setupAsks: number | undefined;
}

// One per bundle, so a waiter is rejected with its own bundle's error class.
let asking: Promise<boolean> | null = null;

const newestAsk = () =>
  (globalThis.setupAsks = (globalThis.setupAsks ?? 0) + 1);

const askEngine = async (): Promise<boolean> => {
  const turn = newestAsk();
  // An answer overtaken by a newer ask or a reset is not remembered.
  const hold = (until: number) => {
    if (turn === globalThis.setupAsks) globalThis.setupCompleteUntil = until;
  };
  // A failed ask drops the held "yes", so no page reads the engine as set up.
  const { initial_setup } = await getSetupStatus().catch((error: unknown) => {
    hold(0);
    throw error;
  });
  // The proxy and the pages are built apart, so only globalThis is common to both.
  hold(initial_setup.complete ? performance.now() + SETUP_COMPLETE_TTL_MS : 0);
  return initial_setup.complete;
};

/**
 * Whether initial setup is finished. Only "yes" is remembered, so an unfinished
 * or silent engine is asked every time. `fresh` sends its own request, whatever
 * is held or already open.
 */
export const isSetupComplete = async ({
  fresh = false,
} = {}): Promise<boolean> => {
  if (!fresh && performance.now() < (globalThis.setupCompleteUntil ?? 0)) {
    return true;
  }
  if (fresh || !asking) {
    const own: Promise<boolean> = askEngine().finally(() => {
      if (asking === own) asking = null;
    });
    asking = own;
  }
  return asking;
};

export const forgetSetupComplete = (): void => {
  newestAsk();
  globalThis.setupCompleteUntil = 0;
  asking = null;
};
