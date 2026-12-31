import { TSourceCatalogueIntake } from '@/core/hooks/useFetchInfiniteSourceCatalogues/types';

// Keyed by the engine's intake enum, so an intake it adds fails typecheck until it has a label.
export const INTAKE_OPTIONS_MAP: Readonly<
  Record<TSourceCatalogueIntake, string>
> = Object.freeze({
  beats: 'Beats',
  receiver: 'Pushed to the receiver',
  fetcher: 'Pulled by a fetcher',
  hyperi_agent: 'Sent by hyperi-agent',
  edge_integration_linux: 'Sent by edge-integration-linux',
  edge_integration_macos: 'Sent by edge-integration-macos',
  windows_event: 'Sent by Fluent Bit, NXLog or OpenTelemetry',
});

export const isKnownIntake = (
  intake: string,
): intake is TSourceCatalogueIntake =>
  Object.hasOwn(INTAKE_OPTIONS_MAP, intake);

/** An intake in words, or as the engine sent it when the console has no label for it. */
export const intakeLabel = (intake: string) =>
  isKnownIntake(intake) ? INTAKE_OPTIONS_MAP[intake] : intake;

/**
 * What the engine takes when no intake is picked: every one the entry lists, or
 * the fetcher alone where it is one.
 */
export const unpickedIntakeLabel = (intakes: readonly string[]) => {
  const only = intakesWhenUnpicked(intakes)[0];
  return intakes.length === 1 || only === 'fetcher'
    ? intakeLabel(only)
    : 'All intakes';
};

/** The intakes a create takes when none is picked. */
export const intakesWhenUnpicked = (listed: readonly string[]) =>
  listed.includes('fetcher') ? ['fetcher'] : listed;

/** The intakes an entry offers as select options, in the order it lists them. */
export const intakeOptionsFor = (intakes: readonly string[]) =>
  intakes.map((value) => ({ value, label: intakeLabel(value) }));

export const INTAKE_OPTIONS = Object.keys(INTAKE_OPTIONS_MAP)
  .filter(isKnownIntake)
  .map((value) => ({ value, label: INTAKE_OPTIONS_MAP[value] }));
