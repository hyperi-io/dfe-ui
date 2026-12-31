import { useContext } from 'react';

import { RbacProtectedContext } from './RbacProtected';

interface UnrestrictedProps {
  children: React.ReactNode;
}
export const Unrestricted = ({ children }: UnrestrictedProps) => {
  const { isAuthorized, isLoading, isError } = useContext(RbacProtectedContext);

  // A failed re-read keeps what the last good permissions allowed.
  if (isLoading || (isError && !isAuthorized)) return null;

  return isAuthorized ? children : null;
};
