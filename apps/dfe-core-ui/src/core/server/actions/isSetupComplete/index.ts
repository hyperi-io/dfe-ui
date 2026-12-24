import { SETUP_COMPLETE_TTL_MS } from '@/core/config/engineTimeout';
import { getSetupStatus } from '@/core/server/actions/getSetupStatus';

type TSetupMemory = {
  completeUntil: number;
  asking: Promise<boolean> | null;
};

declare global {
  var setupMemory: TSetupMemory | undefined;
}

// The proxy and the pages are built apart, so only globalThis is common to both.
const memory = (globalThis.setupMemory ??= { completeUntil: 0, asking: null });

const askEngine = async (): Promise<boolean> => {
  const { initial_setup } = await getSetupStatus();
  if (initial_setup.complete) {
    memory.completeUntil = performance.now() + SETUP_COMPLETE_TTL_MS;
  }
  return initial_setup.complete;
};

/**
 * Whether initial setup is finished. Requests share one call, and only "yes" is
 * remembered, so an unfinished or silent engine is asked every time.
 */
export const isSetupComplete = async (): Promise<boolean> => {
  if (performance.now() < memory.completeUntil) {
    return true;
  }
  memory.asking ??= askEngine().finally(() => {
    memory.asking = null;
  });
  return memory.asking;
};

export const forgetSetupComplete = (): void => {
  memory.completeUntil = 0;
  memory.asking = null;
};
