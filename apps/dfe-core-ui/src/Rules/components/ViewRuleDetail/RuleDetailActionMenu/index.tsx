import { ActionsMenu } from '@/core/components/ActionsMenu';
import { useListRulesContext } from '@/core/contexts/ListRulesContext';
import { TRuleCreateResponse } from '@/core/hooks/useCreateRule/types';
import { CloneRuleModal } from '@/Rules/components/CloneRuleModal';
import { DeleteRuleModal } from '@/Rules/components/DeleteRuleModal';
import { UpdateRuleDrawer } from '@/Rules/components/UpdateRuleDrawer';
import { TRuleDetail } from '@/Rules/hooks/useFetchRuleDetail/types';
import { TRuleUpdateResponse } from '@/Rules/hooks/useUpdateRule/types';
import { IconCopy, IconEdit, IconTrash } from '@repo/dfe-icons';
import { ruleSaveNotice } from '@/core/components/RuleSaveNotice';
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
  const { setSelectedRuleName } = useListRulesContext();

  const onCloneSuccess = (response: TRuleCreateResponse) => {
    setSelectedRuleName(response.rule.name);
    notification.open(ruleSaveNotice(response, 'cloned'));
  };

  const onDeleteSuccess = () => {
    setSelectedRuleName(null);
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
