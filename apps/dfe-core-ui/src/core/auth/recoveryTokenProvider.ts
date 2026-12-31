import { ApiTimeoutError } from '@/core/config/api/client';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { RECOVERY_TOKEN_PROVIDER_ID } from '@/core/config/authSession';
import { ENGINE_WRITE_DEADLINE_MS } from '@/core/config/engineTimeout';
import type { components } from '@repo/dfe-engine-types';
import CredentialsProvider from 'next-auth/providers/credentials';

/* import-scope-drift-disable - (exported for tests) */
/**
 * Spend a recovery token for a recovery session.
 * The token travels in the request body only, and a refusal throws the engine's reason.
 */
export async function authorizeRecoveryToken(
  token: string,
  baseUrl: string,
  headers: Record<string, string> = {},
  fetchImpl: typeof fetch = fetch,
) {
  if (!token) return null;
  let res: Response;
  let answer: unknown;
  try {
    res = await fetchImpl(`${baseUrl}${API_CONFIG.recovery.login}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(ENGINE_WRITE_DEADLINE_MS),
    });
    answer = await res.json().catch((error: unknown) => {
      // A proxy's error page is not JSON; a deadline passing mid-body still throws.
      if (error instanceof SyntaxError) return null;
      throw error;
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new ApiTimeoutError(ENGINE_WRITE_DEADLINE_MS, { cause: error });
    }
    throw error;
  }
  const body = answer as Partial<
    components['schemas']['RecoveryLoginResponse'] &
      components['schemas']['Problem']
  > | null;
  if (!res.ok) {
    throw new Error(
      body?.detail ||
        body?.title ||
        (res.status >= 500
          ? 'The engine is unavailable. Try again shortly.'
          : 'The engine did not accept the recovery token'),
    );
  }
  if (!body?.access_token || !body.user_id || !body.expires_in) {
    throw new Error('The engine answered without a session. Try again.');
  }
  return {
    id: body.user_id,
    name: body.user_id,
    accessToken: body.access_token,
    expiresIn: body.expires_in,
    roles: [],
    recoverySession: true,
  };
}
/* import-scope-drift-enable */

export const recoveryTokenProvider = (
  baseUrl: string,
  headersFor: (
    headers: Record<string, unknown> | undefined,
  ) => Record<string, string>,
) =>
  CredentialsProvider({
    id: RECOVERY_TOKEN_PROVIDER_ID,
    name: 'Recovery token',
    credentials: { token: { label: 'Recovery token', type: 'password' } },
    async authorize(credentials, req) {
      return authorizeRecoveryToken(
        credentials?.token ?? '',
        baseUrl,
        headersFor(req?.headers),
      );
    },
  });
