import { CHANGE_PASSWORD_PATH, RECOVERY_PATH } from '@/core/config/authSession';
import {
  CSP_REQUEST_HEADER,
  contentSecurityPolicy,
  createNonce,
  cspSources,
} from '@/core/config/contentSecurityPolicy';
import { engineTokenCookieFor } from '@/core/config/engineTokenCookie';
import {
  ENGINE_TIMED_OUT_HEADER,
  ENGINE_UNAVAILABLE_PATH,
} from '@/core/config/engineUnavailable';
import {
  LOGIN_CALLBACK_PATH_HEADER,
  pathWithSearch,
} from '@/core/config/loginCallback';
import { EngineUnreachableError } from '@/core/server/actions/getSetupStatus';
import { isSetupComplete } from '@/core/server/actions/isSetupComplete';
import { getToken } from 'next-auth/jwt';
import { withAuth } from 'next-auth/middleware';
import { NextResponse, type NextRequest } from 'next/server';

/*
 * Next.js 16 middleware (renamed middleware -> proxy; nodejs runtime).
 *
 * withAuth guards the (auth) route group. Authentication is checked FIRST and
 * the setup redirect only applies to a request that already carries a session:
 * the wizard's every call is an authenticated engine call, so handing an
 * anonymous visitor the wizard produces a form that 401s on submit. Anonymous →
 * /login, authenticated + incomplete → /setup.
 *
 * Embedded-HyperDX addition: HyperDX runs on its own subdomain and is embedded
 * as an iframe. The fork verifies the engine's ES384 token from a `dfe_token`
 * cookie, so we mirror the session's access token into that cookie scoped to the
 * shared parent domain (DFE_COOKIE_DOMAIN). The iframe subdomain is same-site
 * with the UI, so the cookie rides the iframe request and the fork authenticates
 * the user - no second login. This is auth-method agnostic: it works the same
 * whether the session came from local login or an external OIDC provider.
 *
 * Every page, the self-guarded ones included, leaves here carrying a fresh
 * Content-Security-Policy nonce (src/core/config/contentSecurityPolicy.ts).
 *
 * A page cannot set its own status, so an engine that does not answer is met
 * here: /login, /setup and every authenticated page are rewritten to
 * /engine-unavailable. Next serves a rewrite as 200 whatever status it asks.
 */

// Mirror the session's engine access token into the dfe_token cookie so the
// embedded HyperDX iframe authenticates as the same user. No-op when the request
// carries no session token (e.g. the /login bounce), or when the account must
// still change its issued password and so may use nothing yet.
async function plantEngineTokenCookie(
  req: NextRequest,
  res: NextResponse,
): Promise<void> {
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
  });
  const cookie = engineTokenCookieFor(token, req.nextUrl.protocol === 'https:');
  if (cookie) {
    res.cookies.set(cookie);
  }
}

const authMiddleware = withAuth({
  pages: { signIn: '/login' },
});

type SetupProbe =
  'complete' | 'incomplete' | 'unknown' | EngineUnreachableError;

// Only an engine that did not answer is answered here, with the unavailable page. A
// missing URL passes through for the login page or the authenticated layout to
// name, and any other failure is left to the page.
async function probeSetup({ fresh = false } = {}): Promise<SetupProbe> {
  try {
    return (await isSetupComplete({ fresh })) ? 'complete' : 'incomplete';
  } catch (error) {
    return error instanceof EngineUnreachableError ? error : 'unknown';
  }
}

// Where a session that may use no other page is held: a recovery session, or an issued password.
async function onlyAllowedPath(req: NextRequest): Promise<string | null> {
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
  });
  if (token?.recoverySession === true) return RECOVERY_PATH;
  return token?.passwordChangeRequired === true ? CHANGE_PASSWORD_PATH : null;
}

// Pages that guard themselves in their own layout, so the proxy only adds the policy.
// The unavailable page is here so a rewrite to it can never be sent to /login or rewritten again.
function isSelfGuardedPage(pathname: string): boolean {
  return [
    '/login',
    '/setup',
    '/change-password',
    RECOVERY_PATH,
    ENGINE_UNAVAILABLE_PATH,
  ].some((prefix) => pathname.startsWith(prefix));
}

// The self-guarded pages that read the setup status on render and so fail without the engine.
function readsSetupStatusOnRender(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname === '/setup' ||
    pathname.startsWith('/setup/')
  );
}

// Next stamps the nonce onto its scripts only when the forwarded request carries the policy too.
function policyFor(
  req: NextRequest,
  extraRequestHeaders: Record<string, string> = {},
) {
  const policy = contentSecurityPolicy({
    nonce: createNonce(),
    dev: process.env.NODE_ENV === 'development',
    sources: cspSources({
      apiUrl: process.env.NEXT_PUBLIC_API_URL,
      hyperdxUrl: process.env.HYPERDX_URL,
      hyperdxPort: process.env.HYPERDX_PORT,
      requestHost:
        req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
        req.headers.get('host') ||
        req.nextUrl.host,
    }),
  });
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(CSP_REQUEST_HEADER, policy);
  for (const [name, value] of Object.entries(extraRequestHeaders)) {
    requestHeaders.set(name, value);
  }
  return { policy, request: { headers: requestHeaders } };
}

function nextWithPolicy(
  req: NextRequest,
  extraRequestHeaders: Record<string, string> = {},
): NextResponse {
  const { policy, request } = policyFor(req, extraRequestHeaders);
  const response = NextResponse.next({ request });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

// Rewritten, not redirected: the URL stays, so a reload retries the page the user asked for.
function engineUnavailable(
  req: NextRequest,
  { timedOut }: EngineUnreachableError,
): NextResponse {
  const { policy, request } = policyFor(req, {
    [ENGINE_TIMED_OUT_HEADER]: String(timedOut),
  });
  const url = req.nextUrl.clone();
  url.pathname = ENGINE_UNAVAILABLE_PATH;
  url.search = '';
  const response = NextResponse.rewrite(url, { request, status: 503 });
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

function nextWithCallbackPath(req: NextRequest): NextResponse {
  return nextWithPolicy(req, {
    [LOGIN_CALLBACK_PATH_HEADER]: pathWithSearch(
      req.nextUrl.pathname,
      req.nextUrl.search,
    ),
  });
}

export default async function proxy(
  req: NextRequest,
  event: Parameters<typeof authMiddleware>[1],
) {
  const { pathname } = req.nextUrl;

  if (isSelfGuardedPage(pathname)) {
    // Sign-in and the wizard follow a sign-out or a reset, so neither takes a remembered answer.
    if (readsSetupStatusOnRender(pathname)) {
      const probe = await probeSetup({ fresh: true });
      if (probe instanceof EngineUnreachableError) {
        return engineUnavailable(req, probe);
      }
    }
    return nextWithPolicy(req);
  }

  const result = await authMiddleware(
    req as Parameters<typeof authMiddleware>[0],
    event,
  );
  const isRedirect =
    result instanceof NextResponse && result.headers.has('location');
  if (isRedirect) {
    await plantEngineTokenCookie(req, result);
    return result;
  }

  // Before the wizard and every page: the engine refuses these sessions
  // everything but their own screen.
  const held = await onlyAllowedPath(req);
  if (held) {
    const url = req.nextUrl.clone();
    url.pathname = held;
    url.search = '';
    return NextResponse.redirect(url);
  }

  // Authenticated from here, so the setup status is worth the engine round trip.
  const setup = await probeSetup();
  if (setup instanceof EngineUnreachableError) {
    return engineUnavailable(req, setup);
  }
  if (setup === 'incomplete') {
    const url = req.nextUrl.clone();
    url.pathname = '/setup';
    url.search = '';
    const response = NextResponse.redirect(url);
    await plantEngineTokenCookie(req, response);
    return response;
  }

  const response = nextWithCallbackPath(req);
  await plantEngineTokenCookie(req, response);
  return response;
}

export const config = {
  matcher: [
    /*
     * Match every page except static files and the NextAuth API routes.
     * (auth) group renders at / so we protect the root and its children.
     * /login, /setup and /change-password are matched for the security policy
     * only (isSelfGuardedPage), so auth redirects cannot loop. Each guards
     * itself in its own layout.
     *
     * The health trinity and /metrics are excluded too, and that is load-bearing
     * rather than cosmetic. kubelet probes and Prometheus scrapes carry no session,
     * so withAuth answered them with a 307 to /login -- and k8s counts ANY 2xx/3xx as
     * success, so the probe would have passed while the app was face down: a health
     * check reporting on the login redirect, not on the app. Worse than no probe.
     * Prometheus would have scraped login HTML and recorded nothing.
     *
     * They expose a status string and process/runtime counters -- no user data, no
     * app state. Probes and scrapes are unauthenticated by definition; if this
     * namespace is ever open enough for that to matter, the fix is a NetworkPolicy,
     * not an auth redirect on a health check.
     *
     * brand/ is the logos in public/, which an anonymous client fetches (and
     * /_next/image fetches on its behalf). Behind withAuth they answered 307 to
     * /login. The trailing slash keeps /brandy and /brand-new guarded.
     */
    '/((?!api/auth|_next/static|_next/image|favicon.ico|livez|readyz|metrics|brand/).*)',
  ],
};
