import { ActionsMenu } from '@/core/components/ActionsMenu';
import { useListRulesContext } from '@/RulesV2/contexts/ListRulesContextV2';
import { TRuleCreateResponse } from '@/core/hooks/useCreateRuleV2/types';
import { nameAfterDelete } from '@/core/hooks/useSelectFirstItem';
import { CloneRuleModal } from '@/RulesV2/components/CloneRuleModal';
import { DeleteRuleModal } from '@/RulesV2/components/DeleteRuleModal';
import { RunOnDemandRuleDrawer } from '@/RulesV2/components/RunOnDemandRuleDrawer';
import { UpdateRuleDrawer } from '@/RulesV2/components/UpdateRuleDrawer';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { TRuleUpdateResponse } from '@/RulesV2/hooks/useUpdateRule/types';
import { IconCopy, IconEdit, IconPlayerPlay, IconTrash } from '@repo/dfe-icons';
import { ruleSaveNotice } from '@/RulesV2/components/RuleSaveNotice';
import { App, Button } from 'antd';

interface RuleDetailActionMenuProps {
  onEditSuccess?: (rule: TRuleUpdateResponse) => void;
  rule: TRuleDetail;
  disabled?: boolean;
}

export const RuleDetailActionMenu = ({
  rule,
  onEditSuccess,
  disabled,
}: RuleDetailActionMenuProps) => {
  const { notification } = App.useApp();
  const { data, setSelectedRuleName } = useListRulesContext();

  const onCloneSuccess = (response: TRuleCreateResponse) => {
    setSelectedRuleName(response.rule.name);
    notification.open(ruleSaveNotice(response, 'cloned'));
  };

  const onDeleteSuccess = () => {
    setSelectedRuleName(nameAfterDelete(data.items, rule.name));
    notification.success({
      title: `Rule ${rule.display_name ?? rule.name} deleted successfully`,
      placement: 'bottomLeft',
    });
  };

  return (
    <ActionsMenu
      closeOnSelect
      disabled={disabled}
      placement="left"
      classNames={{
        menu: 'w-48 p-0',
      }}
    >
      <UpdateRuleDrawer
        key="update-rule"
        rule={rule}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconEdit />}
            aria-label="Edit Rule"
          >
            Edit Rule
          </Button>
        }
        onSuccess={onEditSuccess}
      />
      <RunOnDemandRuleDrawer
        key="run-on-demand-rule"
        rule={rule}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconPlayerPlay />}
            aria-label="Run on Demand Rule"
          >
            Run on Demand Rule
          </Button>
        }
      />
      <CloneRuleModal
        key="clone-rule"
        rule={rule}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconCopy />}
            aria-label="Clone Rule"
          >
            Clone Rule
          </Button>
        }
        onSuccess={onCloneSuccess}
      />

      <DeleteRuleModal
        key="delete-rule"
        rule={rule}
        associatedHuntCount={rule.associated_hunt_count}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconTrash />}
            aria-label="Delete Rule"
          >
            Delete Rule
          </Button>
        }
        onSuccess={onDeleteSuccess}
      />
    </ActionsMenu>
  );
};
