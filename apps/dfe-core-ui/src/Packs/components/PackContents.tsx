import { GROUP_TITLE, LIST, SECTION_TITLE } from '@/Packs/utils/looks';
import {
  byKind,
  kindWords,
  shownValue,
  type PackDetail,
  type PackObject,
  type PackParameter,
} from '@/Packs/utils/pack';
import { count } from '@/Packs/utils/shared';

const objectNote = ({ kind, state, applied }: PackObject) => {
  if (state === 'edited') return 'Edited since. An update keeps the edits.';
  if (state === 'missing') {
    return 'Deleted since. An update leaves it deleted.';
  }
  if (applied !== false) return null;
  return kind === 'sources' ? 'No table yet.' : 'Not in the console yet.';
};

const noteOf = (item: PackObject | { kind: string; name: string }) =>
  'state' in item ? objectNote(item) : null;

const Note = ({ children }: { children: string }) => (
  <div className="text-foreground-muted dark:text-dark-foreground-muted">
    {children}
  </div>
);

const parameterValue = ({ value, default: fallback }: PackParameter) => {
  if (value != null) return `Set to: ${shownValue(value)}`;
  return fallback != null ? `Default: ${shownValue(fallback)}` : 'Not set';
};

const Items = ({ pack }: { pack: PackDetail }) => {
  const installed = Boolean(pack.installed_version);
  const items: (PackObject | { kind: string; name: string })[] =
    (installed ? pack.objects : pack.contents) ?? [];
  if (!items.length) return null;

  return (
    <section className="flex flex-col gap-2">
      <h3 className={SECTION_TITLE}>
        {installed ? 'What it installed' : 'What it brings'}
      </h3>
      {byKind(items).map((group) => {
        const notes = new Set(group.items.map(noteOf));
        // A note every item shares goes under the title.
        const common =
          group.items.length > 1 && notes.size === 1 && [...notes][0];
        return (
          <div key={group.kind}>
            <h4 className={GROUP_TITLE}>
              {kindWords(group.kind)} ({count(group.items.length)})
            </h4>
            {common && <Note>{common}</Note>}
            <ul className={LIST}>
              {group.items.map((item) => {
                const note = !common && noteOf(item);
                return (
                  <li key={item.name} className="wrap-anywhere">
                    {item.name}
                    {note && <Note>{note}</Note>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
};

/** The engine's version range in words, or as it stands where it isn't a plain minimum. */
const versionWords = (range: string) =>
  range.startsWith('>=') && !range.includes(',')
    ? `${range.slice(2).trim()} or later`
    : range;

const appNeeds = (needs: NonNullable<PackDetail['needs_apps']>) =>
  [...new Set(needs.map(({ app }) => app))].map((app) => {
    const sources = needs
      .filter((need) => need.app === app)
      .flatMap(({ source }) => source ?? []);
    if (!sources.length) return app;
    const word = sources.length === 1 ? 'source' : 'sources';
    return `${app} for the ${word} ${sources.join(', ')}`;
  });

const Needs = ({ pack }: { pack: PackDetail }) => {
  const needs = [
    ...(pack.needs_dfe ? [`DFE ${versionWords(pack.needs_dfe)}`] : []),
    ...(pack.needs_packs ?? []).map((name) => `The pack ${name}`),
    ...appNeeds(pack.needs_apps ?? []),
  ];
  if (!needs.length) return null;

  return (
    <section>
      <h3 className={SECTION_TITLE}>What it needs</h3>
      <ul className={LIST}>
        {needs.map((need) => (
          <li key={need}>{need}</li>
        ))}
      </ul>
    </section>
  );
};

const Parameters = ({ pack }: { pack: PackDetail }) => {
  if (!pack.parameters?.length) return null;

  return (
    <section>
      <h3 className={SECTION_TITLE}>Parameters</h3>
      <dl className="m-0">
        {pack.parameters.map((parameter) => (
          <div key={parameter.name}>
            <dt className="font-semibold">{parameter.name}</dt>
            <dd className="m-0 wrap-anywhere">
              {parameter.description}
              <div>{parameterValue(parameter)}</div>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export const PackContents = ({ pack }: { pack: PackDetail }) => {
  // The engine leaves these out for a caller who doesn't read every org.
  if (!pack.contents && !pack.objects && !pack.parameters) {
    return pack.problem ? null : (
      <p className="m-0">
        Your account sees this pack&apos;s summary and organisations only.
      </p>
    );
  }

  return (
    <>
      <Items pack={pack} />
      <Needs pack={pack} />
      <Parameters pack={pack} />
    </>
  );
};
