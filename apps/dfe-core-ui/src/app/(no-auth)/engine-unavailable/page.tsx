import { ENGINE_TIMED_OUT_HEADER } from '@/core/config/engineUnavailable';
import { EngineUnavailableScene } from '@/core/scenes/EngineUnavailableScene';
import { headers } from 'next/headers';

// Answered by the proxy's rewrite (src/proxy.ts), which carries the 503 and the
// per-request nonce: never prerendered.
export const dynamic = 'force-dynamic';

export default async function EngineUnavailable() {
  const sent = await headers();
  return (
    <EngineUnavailableScene
      timedOut={sent.get(ENGINE_TIMED_OUT_HEADER) === 'true'}
    />
  );
}
