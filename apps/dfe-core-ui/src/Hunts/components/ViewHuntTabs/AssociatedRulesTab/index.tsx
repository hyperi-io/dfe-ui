import { SeverityIcon } from '@/core/components/SeverityIcon';
import { RuleFault } from '@/Hunts/components/ViewHuntTabs/RuleFault';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { ruleTitle } from '@/Hunts/utils/ruleTitle';
import { IconExternalLink } from '@repo/dfe-icons';
import { Card } from 'antd';

import Link from 'next/link';

export const AssociatedRulesTab = ({
  rules,
}: {
  rules: THuntDetailResponse['rules'];
}) => {
  return (
    <ul className="flex flex-col gap-2">
      {rules?.map((rule) => {
        const title = ruleTitle(rule);
        return (
          <li key={rule.rule_name}>
            <Link
              href={`/rules?name=${encodeURIComponent(rule.rule_name)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Card size="small" classNames={{ body: 'flex flex-col gap-2' }}>
                <div className="flex justify-between gap-2 w-full">
                  <div className="min-w-0 break-words">
                    <p className="flex items-center gap-2 font-medium">
                      {rule.severity && (
                        <SeverityIcon severity={rule.severity} />
                      )}
                      <span className="min-w-0 wrap-anywhere">{title}</span>
                    </p>
                    {title !== rule.rule_name && (
                      <p className="text-xs text-foreground/60 dark:text-dark-foreground/60">
                        {rule.rule_name}
                      </p>
                    )}
                  </div>
                  <IconExternalLink />
                </div>

                <p className="text-sm text-foreground/60 dark:text-dark-foreground/60">
                  {rule.description || 'No description'}
                </p>
                <RuleFault rule={rule} />
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
};
