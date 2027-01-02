import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';

/** The rule's title or its file name where it has none. */
export const ruleTitle = ({
  display_name,
  rule_name,
}: NonNullable<THuntDetailResponse['rules']>[number]) =>
  display_name || rule_name;
