import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { ruleTitle } from '@/Hunts/utils/ruleTitle';
import { Alert } from 'antd';

type TRule = NonNullable<THuntDetailResponse['rules']>[number];

/** The engine's words on why it can't tell which organisations a rule is for. */
export const RuleFault = ({ rule, named }: { rule: TRule; named?: boolean }) =>
  rule.fault ? (
    <Alert
      type="warning"
      showIcon
      className="mt-2"
      title={named ? `${ruleTitle(rule)}: ${rule.fault}` : rule.fault}
    />
  ) : null;
