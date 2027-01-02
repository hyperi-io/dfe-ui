import isEqual from 'lodash/isEqual';

type TReadOnEveryGet = {
  associated_hunt_count?: number;
  warnings?: unknown;
  sql_errors?: unknown;
};

export class RuleChangedError extends Error {
  constructor() {
    super(
      'The rule changed since you opened it, so nothing was saved. What you entered is still here: close this and open it again to work from the latest.',
    );
  }
}

/** The stored rule a write replaces, without what each read works out. */
const replaceable = ({
  associated_hunt_count: _hunts,
  warnings: _warnings,
  sql_errors: _errors,
  ...rule
}: TReadOnEveryGet) => rule;

/** Refuses a save when the stored rule no longer matches what was opened. */
export const assertRuleUnchanged = <T extends TReadOnEveryGet>(
  opened: T,
  latest: T,
) => {
  if (!isEqual(replaceable(opened), replaceable(latest))) {
    throw new RuleChangedError();
  }
};
