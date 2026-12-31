import { getApiErrorResponseBody } from '@/core/config/api/client';
import { WriteProblem } from '@/Packs/utils/shared';

const inTheWay = (error: Error): string[] => {
  const body = getApiErrorResponseBody(error);
  return body && 'objects' in body && Array.isArray(body.objects)
    ? body.objects.map(String)
    : [];
};

/** What to do about the objects a refusal names. */
const NextStep = ({ error }: { error: Error }) => {
  const objects = inTheWay(error);
  if (!objects.length) return null;
  const code = getApiErrorResponseBody(error)?.code;
  if (code !== 'pack_object_taken') {
    const names = objects.join(', ');
    return (
      <p className="m-0">
        {code === 'pack_in_use'
          ? `Change or delete ${names} first, then check again.`
          : `In the way: ${names}`}
      </p>
    );
  }
  const feeds = objects
    .filter((object) => object.startsWith('feeds/'))
    .map((object) => object.slice('feeds/'.length));

  return (
    <>
      <p className="m-0">Delete what is already there, then check again.</p>
      {feeds.map((feed) => (
        <p key={feed} className="m-0 wrap-anywhere">
          A rule feed is deleted from the command line:{' '}
          <code>dfe feeds delete {feed}</code>
        </p>
      ))}
    </>
  );
};

/** Why the engine refused a plan or a change. */
export const Refusal = ({ error }: { error: Error | null }) =>
  error && (
    <>
      <WriteProblem error={error} />
      <NextStep error={error} />
    </>
  );
