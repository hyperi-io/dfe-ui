import { useFetchSetupStatus } from '@/core/hooks/useFetchSetupStatus';
import { cn } from '@/core/utils/style';
import { Alert, Button, Spin, Tabs } from 'antd';
import { LocalLoginForm } from './LocalLoginForm';
import { readLoginChoice } from './loginChoice';
import { LoginWithOidcForm } from './LoginWithOidcForm';

export const LoginLocalOidcSwitch = ({
  callbackUrl,
  className,
  active = true,
}: {
  callbackUrl: string;
  className?: string;
  /** False while another way in is on screen, which ends a sign-in still starting here. */
  active?: boolean;
}) => {
  const { data, isLoading, isFetching, error, refetch } = useFetchSetupStatus();
  const oidc_providers = data?.oidc_providers ?? [];
  if (isLoading) {
    // Keep the form slot's min-height so the card (and logo above it) do not
    // jump when setup finishes and the real form mounts.
    return (
      <div
        className={cn(
          'w-full flex flex-col items-center justify-center',
          className,
        )}
      >
        <Spin />
        <span className="sr-only">Loading setup</span>
      </div>
    );
  }

  // A failed setup read leaves the OIDC choice unknown, so the failure is shown.
  const failure = error && (
    <Alert
      type="error"
      showIcon
      className="w-full mb-2"
      title="Could not load the sign-in options"
      action={
        <Button size="small" loading={isFetching} onClick={() => refetch()}>
          Try again
        </Button>
      }
    />
  );

  const choice =
    oidc_providers.length > 0 ? (
      <Tabs
        className={cn('w-full', className)}
        defaultActiveKey={
          readLoginChoice()?.method === 'local' ? 'local' : 'oidc'
        }
        items={[
          {
            label: 'Login with OIDC',
            key: 'oidc',
            children: (
              <LoginWithOidcForm
                oidc_providers={oidc_providers}
                callbackUrl={callbackUrl}
                active={active}
              />
            ),
          },
          {
            label: 'Login with Local',
            key: 'local',
            children: <LocalLoginForm callbackUrl={callbackUrl} rememberable />,
          },
        ]}
      />
    ) : (
      <LocalLoginForm callbackUrl={callbackUrl} className={className} />
    );

  return (
    <>
      {failure}
      {choice}
    </>
  );
};
