'use client';

import { GenericErrorPage } from '@/core/components/GenericError';
import { navigateWithReload } from '@/core/utils/navigation';
import { IconRefresh } from '@repo/dfe-icons';
import { Button } from 'antd';
import { useEffect } from 'react';

const RETRY_MS = 10_000;

// Full-page state for a console whose engine does not answer. The proxy serves
// it, with a 503, in place of any page that reads the engine on render, so the
// reload re-requests the URL the user is on.
export const EngineUnavailableScene = ({
  timedOut = false,
}: {
  /** The wait for the engine ran out, so the page tries again by itself. */
  timedOut?: boolean;
}) => {
  useEffect(() => {
    if (!timedOut) return;
    const retry = setTimeout(
      () => navigateWithReload(window.location.href),
      RETRY_MS,
    );
    return () => clearTimeout(retry);
  }, [timedOut]);

  return (
    <GenericErrorPage
      className="min-h-screen w-full px-4 bg-background text-foreground dark:bg-dark-background dark:text-dark-foreground"
      title={
        timedOut
          ? 'The DFE engine has not answered yet'
          : 'Cannot reach the DFE engine'
      }
      description={
        timedOut
          ? 'It may still be starting. The console tries again every 10 seconds.'
          : 'The console could not connect to the engine. Check that it is running, then try again.'
      }
      action={
        <Button
          className="mt-6"
          icon={<IconRefresh />}
          onClick={() => navigateWithReload(window.location.href)}
        >
          Try again
        </Button>
      }
    />
  );
};
