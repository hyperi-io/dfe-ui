import { oidcLinkProvider } from '@/core/auth/oidcLinkProvider';
import { oidcTokenProvider } from '@/core/auth/oidcTokenProvider';
import { recoveryTokenProvider } from '@/core/auth/recoveryTokenProvider';
import { ApiTimeoutError } from '@/core/config/api/client';
import {
  ENGINE_READ_DEADLINE_MS,
  ENGINE_WRITE_DEADLINE_MS,
} from '@/core/config/engineTimeout';
import { renewEngineSession } from '@/core/auth/renewEngineSession';
import { safeRedirectPath } from '@/core/config/loginCallback';
import { authMePath } from '@/core/hooks/useAuthMe/api';
import { loginPath } from '@/core/hooks/useLogin/api';
import { createLogger } from '@/core/server/logger';
import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';

/** The engine as the server reaches it; every server-side engine call starts here. */
export const engineBaseUrl =
  process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '';
const baseUrl = engineBaseUrl;

/* import-scope-drift-disable - (exported for tests) */
/** The browser's X-Forwarded-For chain, so the engine's login audit can name the client rather than this pod. */
export function forwardedForHeader(
  headers: Record<string, unknown> | undefined,
): Record<string, string> {
  const value = headers?.['x-forwarded-for'];
  const chain = Array.isArray(value) ? value.join(', ') : value;
  return typeof chain === 'string' && chain.trim() !== ''
    ? { 'X-Forwarded-For': chain.trim() }
    : {};
}
/* import-scope-drift-enable */

/** Never empty, because NextAuth reads an empty error as a successful sign-in. */
async function loginRefusal(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as {
    detail?: unknown;
  } | null;
  if (typeof body?.detail === 'string' && body.detail.trim() !== '') {
    return body.detail;
  }
  if (res.status === 429) {
    const wait = Number(res.headers.get('retry-after'));
    return wait > 0
      ? `Too many failed attempts; try again in ${wait} seconds`
      : 'Too many failed attempts; try again later';
  }
  return res.status >= 500
    ? 'The engine is unavailable. Try again shortly.'
    : `The engine rejected the sign-in (HTTP ${res.status})`;
}

const NO_SESSION = 'The engine answered without a session. Try again.';

/** Local-account flow: POST /auth/login then GET /me for roles. */
const credentialsProvider = CredentialsProvider({
  name: 'Credentials',
  credentials: {
    username: { label: 'Username', type: 'text' },
    password: { label: 'Password', type: 'password' },
  },
  // A thrown message reaches the login form, and a null reads as a wrong password.
  async authorize(credentials, req) {
    if (!credentials?.username || !credentials?.password) return null;
    let tokenData: {
      access_token: string;
      expires_in?: number;
      password_change_required?: boolean;
      recovery_session?: boolean;
      roles?: string[];
    };
    let roles: string[];
    let deadlineMs = ENGINE_WRITE_DEADLINE_MS;
    try {
      const loginRes = await fetch(`${baseUrl}${loginPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...forwardedForHeader(req?.headers),
        },
        body: JSON.stringify({
          username: credentials.username,
          password: credentials.password,
        }),
        signal: AbortSignal.timeout(ENGINE_WRITE_DEADLINE_MS),
      });
      if (loginRes.status === 401) return null;
      if (!loginRes.ok) throw new Error(await loginRefusal(loginRes));
      tokenData = (await loginRes.json()) as typeof tokenData;
      if (
        !tokenData.access_token ||
        (tokenData.recovery_session === true && !tokenData.expires_in)
      ) {
        throw new Error(NO_SESSION);
      }
      // A recovery session holds no roles, and /me answers it 403.
      if (tokenData.recovery_session === true) {
        return {
          id: credentials.username,
          name: credentials.username,
          accessToken: tokenData.access_token,
          expiresIn: tokenData.expires_in,
          roles: [],
          recoverySession: true,
        };
      }

      deadlineMs = ENGINE_READ_DEADLINE_MS;
      const meRes = await fetch(`${baseUrl}${authMePath}`, {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
        signal: AbortSignal.timeout(ENGINE_READ_DEADLINE_MS),
      });
      // A refused token is no sign-in; any other failed profile read keeps the login's roles.
      if (meRes.status === 401) throw new Error(NO_SESSION);
      const me =
        meRes.ok &&
        meRes.headers.get('content-type')?.includes('application/json')
          ? ((await meRes.json()) as { roles?: string[] })
          : undefined;
      roles = me?.roles ?? tokenData.roles ?? [];
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new ApiTimeoutError(deadlineMs, { cause: error });
      }
      // A 200 that isn't JSON, such as a proxy's own page.
      if (error instanceof SyntaxError) {
        throw new Error(NO_SESSION, { cause: error });
      }
      throw error;
    }

    return {
      id: credentials.username,
      name: credentials.username,
      accessToken: tokenData.access_token,
      expiresIn: tokenData.expires_in ?? 86400,
      roles,
      passwordChangeRequired: tokenData.password_change_required === true,
    };
  },
});

const authLogger = createLogger('dfe-ui.auth');

// The OIDC hand-back provider: an external IdP login lands on /login/oidc with an engine token.
export const authOptions: NextAuthOptions = {
  logger: {
    error: (code, metadata) => authLogger.error(code, { metadata }),
    warn: (code) => authLogger.warn(code),
    debug: (code, metadata) => authLogger.debug(code, { metadata }),
  },
  providers: [
    credentialsProvider,
    oidcTokenProvider(baseUrl),
    oidcLinkProvider(baseUrl, forwardedForHeader),
    recoveryTokenProvider(baseUrl, forwardedForHeader),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        const expiresIn = (user as { expiresIn?: number }).expiresIn ?? 86400;
        token.accessToken = (user as { accessToken?: string }).accessToken;
        token.accessTokenExpiresAt = Date.now() + expiresIn * 1000;
        token.roles = (user as { roles?: string[] }).roles ?? [];
        token.passwordChangeRequired = user.passwordChangeRequired === true;
        if (user.recoverySession === true) {
          token.recoverySession = true;
        } else {
          delete token.recoverySession;
        }
        delete token.error;
        return token;
      }

      // An update carries no trusted data: the engine renews what the session already holds.
      if (trigger === 'update') {
        return renewEngineSession(token, baseUrl);
      }

      if (
        typeof token.accessTokenExpiresAt === 'number' &&
        Date.now() >= token.accessTokenExpiresAt
      ) {
        return {
          ...token,
          error: 'AccessTokenExpired',
        };
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? '';
        (session.user as { accessToken?: string }).accessToken =
          token.accessToken as string | undefined;
        (session.user as { roles?: string[] }).roles =
          (token.roles as string[]) ?? [];
      }
      if (token.error === 'AccessTokenExpired') {
        session.error = 'AccessTokenExpired';
      } else {
        delete session.error;
      }
      session.accessTokenExpiresAt = token.accessTokenExpiresAt;
      session.passwordChangeRequired = token.passwordChangeRequired === true;
      if (token.recoverySession === true) {
        session.recoverySession = true;
      }
      return session;
    },
    async redirect({ url, baseUrl: origin }) {
      return `${origin}${safeRedirectPath(url, origin)}`;
    },
  },
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  secret: process.env.NEXTAUTH_SECRET,
};
