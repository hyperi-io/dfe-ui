import { authOptions } from '@/core/config/auth';
import {
  isAppShellSession,
  isRecoverySession,
} from '@/core/config/authSession';
import { loginRedirectPath } from '@/core/config/loginCallback';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';

// Consults the session: never static.
export const dynamic = 'force-dynamic';

// The route's only guard, since the proxy skips it.
export default async function RecoveryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  if (!isAppShellSession(session)) {
    redirect(loginRedirectPath('/'));
  }
  if (!isRecoverySession(session)) {
    redirect('/');
  }

  return children;
}
