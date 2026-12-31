import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { NotificationCard } from '@/core/components/NotificationCard';
import { useFetchSetupStatus } from '@/core/hooks/useFetchSetupStatus';
import { useFetchSecurityAccount } from '@/Settings/hooks/accounts/useFetchSecurityAccount';
import { IconInfoCircle } from '@repo/dfe-icons';
import { Button, Spin } from 'antd';
import { AccountDetailCard } from './AccountDetailCard';
import { RecoveryTokensCard } from './RecoveryTokensCard';
import { ResetPasswordModal } from './ResetPasswordModal';

// The recovery account a gitops deployment seeds from its deploy repo; the name is fixed.
const BREAKGLASS_USERNAME = 'breakglass';

const RETIRED_REASON =
  'This account is retired and cannot sign in, so there is nothing to reset.';
const INACTIVE_REASON =
  'This account is deactivated and cannot sign in. Reactivate it first.';
const STALE_REASON = 'The setup status could not be read. Retry first.';

export const SecurityAccountsDetails = () => {
  const {
    data: setupStatus,
    isLoading: isLoadingStatus,
    error: statusError,
    refetch: refetchStatus,
  } = useFetchSetupStatus();
  // The deployment may rename its admin, so no account is read until the engine names it.
  const adminName = setupStatus ? setupStatus.admin_username || 'admin' : null;

  const admin = useFetchSecurityAccount({ username: adminName });
  const breakGlass = useFetchSecurityAccount({
    username: BREAKGLASS_USERNAME,
  });

  const isLoading = isLoadingStatus || admin.isLoading || breakGlass.isLoading;
  const failure = statusError ?? admin.error ?? breakGlass.error;
  const retired = !!setupStatus?.admin_retired;
  let resetBlocked: string | undefined;
  if (statusError) {
    resetBlocked = STALE_REASON;
  } else if (retired) {
    resetBlocked = RETIRED_REASON;
  } else if (admin.data && !admin.data.enabled) {
    resetBlocked = INACTIVE_REASON;
  }
  const noAccounts = !isLoading && !failure && !admin.data && !breakGlass.data;

  return (
    <div className="flex flex-col gap-4">
      {admin.data && (
        <AccountDetailCard
          account={admin.data}
          retired={retired}
          action={
            <ResetPasswordModal
              username={admin.data.username}
              disabledReason={resetBlocked}
            />
          }
        />
      )}
      {breakGlass.data && (
        <AccountDetailCard
          account={breakGlass.data}
          action={<ResetPasswordModal username={breakGlass.data.username} />}
        />
      )}

      <RecoveryTokensCard />

      {failure && <ApiErrorNotification error={failure} />}
      {statusError && (
        <Button className="self-start" onClick={() => void refetchStatus()}>
          Retry
        </Button>
      )}

      {noAccounts && (
        <NotificationCard
          className="w-full"
          classNames={{ container: 'min-w-0', description: 'break-words' }}
          type="warning"
          icon={<IconInfoCircle />}
          title="This deployment has no admin or break-glass account"
          description="To get the admin back, set DFE_ENGINE_AUTH_LOCAL_ADMIN_PASSWORD for the engine and restart it. If the admin was retired, first remove admin_retired from governance/settings/auth.yaml in the deploy repo."
        />
      )}

      {isLoading && (
        <span className="flex items-center gap-2 w-full justify-center mt-4">
          <Spin /> <span className="sr-only">Loading security accounts...</span>
        </span>
      )}
    </div>
  );
};
