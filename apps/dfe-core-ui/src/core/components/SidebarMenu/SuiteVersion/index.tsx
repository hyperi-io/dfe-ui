'use client';

import { uiBuildVersion } from '@/core/appVersion/buildVersion';
import { Tooltip } from '@/core/components/Tooltip';
import { useFetchSystemVersion } from '@/core/hooks/useFetchSystemVersion';
import { cn } from '@/core/utils/style';

const UI_APP = 'dfe-ui';

interface SuiteVersionProps {
  className?: string;
}

// A component pin is a container ref (`v1.20.0@sha256:...`), the engine and
// app versions are bare numbers, so trim to the tag and let one `v` do the
// work for all of them.
const versionTag = (version: string) => version.split('@')[0].replace(/^v/, '');

const componentLabel = (name: string, version: string) =>
  `${name} v${versionTag(version)}`;

// The suite version is what an operator quotes in a support conversation, so
// it is the one line in the sidebar; everything it resolves to -- engine, the
// console build actually running, and every pinned app -- is on hover.
export const SuiteVersion = ({ className }: SuiteVersionProps) => {
  const { data } = useFetchSystemVersion();
  const consoleVersion = uiBuildVersion();

  if (!data) {
    return null;
  }

  const consoleTag = consoleVersion ? versionTag(consoleVersion) : undefined;
  // The ui pin repeats the console build except mid-rollout or on a dev build, so it shows only then.
  const differsFromConsole = (version: string) =>
    versionTag(version) !== consoleTag;

  const appEntries = Object.entries(data.apps)
    .filter(([name, version]) => name !== UI_APP || differsFromConsole(version))
    .map(([name, version]) => componentLabel(name, version));
  // The apps map names dfe-ui when the deploy repo pins it, and ui then repeats it.
  const uiLine =
    data.ui && !(UI_APP in data.apps) && differsFromConsole(data.ui)
      ? componentLabel('ui', data.ui)
      : null;

  const tooltipLines = [
    componentLabel('engine', data.engine),
    uiLine,
    consoleVersion ? componentLabel('console', consoleVersion) : null,
    ...appEntries,
  ].filter((line): line is string => Boolean(line));

  return (
    <Tooltip
      title={
        <div className="flex flex-col">
          {tooltipLines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
      }
      placement="top"
    >
      <p
        className={cn(
          'text-sm text-gray-400 dark:text-gray-500 cursor-default',
          className,
        )}
      >
        {data.stack ?? data.engine}
      </p>
    </Tooltip>
  );
};
