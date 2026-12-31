'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { NotificationCard } from '@/core/components/NotificationCard';
import { useTheme } from '@/core/contexts/ClientContext/ThemeContext';
import { useHyperdxUrl } from '@/core/contexts/HyperdxContext';
import { UsageOverviewStrip } from '@/Usage/components/UsageOverviewStrip';

import { observeFeaturePath } from './observePath';

/** The console path whose page carries the usage headline above the frame. */
const USAGE_STRIP_PATH = 'dashboards';

/**
 * DFE Observe - embeds the HyperDX fork as a seamless sibling inside the dfe-ui
 * shell (sidebar + content). HyperDX runs chromeless (?embed=1 -> no AppNav) so
 * there is a single nav (dfe-ui's). The optional catch-all maps the dfe-ui path to
 * the HyperDX route: /observe -> /search, /observe/search/list -> /search/list, etc.
 *
 * Our own query params are forwarded to that route, and OBSERVE_ALIASES adds
 * dfe-ui paths that map to a HyperDX route plus params. embed and theme are set
 * last and win, so a caller cannot spoof the chrome or the palette.
 *
 * Theme sync: dfe-ui owns light/dark; we postMessage the current colorMode to the
 * iframe on load and on every toggle so the embedded hyperdx matches (seamless).
 *
 * The embed target comes from useHyperdxUrl (runtime, deployment-provided) --
 * a build-inlined NEXT_PUBLIC_ read here would bake the container's empty
 * value into the bundle.
 */
/**
 * dfe-ui paths that are a HyperDX route plus fixed params.
 *
 * Detections gets its own path rather than a query string on /observe/search
 * so the sidebar's pathname matching can tell the two entries apart, and so it
 * always opens on the detections rather than resuming the user's last source.
 * `source` is matched by NAME -- ids are per-deployment, and the fork seeds this
 * table as `hunts` (api/src/dfe/controllers/org-connection.ts).
 */
const OBSERVE_ALIASES: Record<
  string,
  { feature: string; params: Record<string, string> }
> = {
  'hunt-results': { feature: 'search', params: { source: 'hunts' } },
  // HyperDX's /dashboards is the unsaved "temporary dashboard" editor; the
  // saved ones are listed at /dashboards/list, which is what the sidebar means.
  dashboards: { feature: 'dashboards/list', params: {} },
};

export default function ObservePage() {
  const params = useParams<{ feature?: string[] }>();
  const searchParams = useSearchParams();
  const { colorMode, restored } = useTheme();
  const hyperdxUrl = useHyperdxUrl();
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const path = observeFeaturePath(params?.feature);
  const alias = OBSERVE_ALIASES[path];
  const feature = alias?.feature ?? path;

  // Before the iframe navigates, contentWindow is still about:blank on OUR
  // origin, so posting to the HyperDX origin is refused and the message is lost.
  const hasNavigated = useRef(false);

  const sendTheme = useCallback(() => {
    if (!hyperdxUrl || !hasNavigated.current) return;
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'DFE_SET_THEME', theme: colorMode },
      hyperdxUrl,
    );
  }, [colorMode, hyperdxUrl]);

  // A loaded frame keeps the theme in its address, since a new one reloads the app.
  const view = `${path}?${searchParams?.toString() ?? ''}`;
  const [loaded, setLoaded] = useState<{ view: string; theme: string }>();
  // Another view's frame has replaced the loaded one, so its theme is dropped.
  if (loaded && loaded.view !== view) setLoaded(undefined);
  const urlTheme = loaded?.view === view ? loaded.theme : colorMode;

  const handleLoad = useCallback(() => {
    hasNavigated.current = true;
    setLoaded({ view, theme: urlTheme });
    sendTheme();
  }, [sendTheme, view, urlTheme]);

  // Re-sync on every dfe-ui theme toggle.
  useEffect(() => {
    sendTheme();
  }, [sendTheme]);

  // undefined covers both "not mounted yet" and "deployment has no HyperDX";
  // the message only matters in the second case and the first lasts one frame.
  if (!hyperdxUrl) {
    return (
      <div className="w-full h-full p-4 bg-background dark:bg-dark-background">
        <NotificationCard
          classNames={{
            title: 'dark:text-dark-background',
            description: 'dark:text-dark-background',
          }}
          title="Search is not configured for this deployment."
          type="warning"
        />
      </div>
    );
  }

  // A frame opened before the saved theme is read can load in the wrong one and
  // miss the message that corrects it.
  if (!restored) return null;

  // Initial theme in the URL so the first paint already matches (avoids a flash);
  // subsequent toggles go via postMessage above.
  const query = new URLSearchParams(searchParams?.toString() ?? '');
  for (const [key, value] of Object.entries(alias?.params ?? {})) {
    query.set(key, value);
  }
  query.set('embed', '1');
  query.set('theme', urlTheme);
  const src = `${hyperdxUrl}/${feature}?${query.toString()}`;

  const iframe = (
    <iframe
      ref={iframeRef}
      src={src}
      title="DFE Observe"
      onLoad={handleLoad}
      allow="clipboard-read; clipboard-write"
      style={{
        display: 'block',
        width: '100%',
        height: path === USAGE_STRIP_PATH ? '100%' : '100vh',
        border: 'none',
      }}
    />
  );

  // The dashboards list opens on the usage headline, with the frame filling what is left.
  if (path === USAGE_STRIP_PATH) {
    return (
      <div className="flex h-screen flex-col bg-background dark:bg-dark-background">
        <UsageOverviewStrip />
        <div className="min-h-0 flex-1">{iframe}</div>
      </div>
    );
  }

  return iframe;
}
