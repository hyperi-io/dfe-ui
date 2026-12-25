import type { TIssuedRecoveryTokens } from '@/core/hooks/useRecovery';

const STORAGE_KEY = 'dfe-recovery-held';

/** A set waiting for review, without its tokens: the engine's status does not report one. */
export type THeldSet = {
  issued_at: string;
  replaces: boolean;
  git: TIssuedRecoveryTokens['git'];
};

export const readHeldSet = (): THeldSet | undefined => {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as THeldSet) : undefined;
  } catch {
    return undefined;
  }
};

/** Remembers the held set for this tab, or forgets it. */
export const storeHeldSet = (held: THeldSet | undefined) => {
  try {
    if (held) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(held));
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // A browser that refuses storage loses the note on a revisit, nothing else.
  }
};
