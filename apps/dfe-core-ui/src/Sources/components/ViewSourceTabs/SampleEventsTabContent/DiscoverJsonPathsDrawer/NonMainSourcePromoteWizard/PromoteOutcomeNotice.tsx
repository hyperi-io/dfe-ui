import { NotificationCard } from '@/core/components/NotificationCard';
import { TPromoteFieldResponse } from '@/Sources/hooks/usePromoteFields/types';

/** A commit that did not take every field: what failed, and why. */
export const PromoteOutcomeNotice = ({
  response: { results },
}: {
  response: TPromoteFieldResponse;
}) => {
  const failed = results.filter(({ status }) => status !== 'ok');
  const promoted = results.length - failed.length;

  return (
    <NotificationCard
      type={promoted ? 'warning' : 'error'}
      title={
        promoted
          ? `Only ${promoted} of ${results.length} fields were promoted`
          : 'No fields were promoted'
      }
      description={
        <>
          <p className="m-0">These fields failed and are still selected:</p>
          <ul>
            {failed.map(({ json_path, error }) => (
              <li key={json_path}>
                <span className="font-mono">{json_path}</span>:{' '}
                {error ?? 'No reason given'}
              </li>
            ))}
          </ul>
        </>
      }
    />
  );
};
