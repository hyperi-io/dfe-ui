import { ActionsMenu } from '@/core/components/ActionsMenu';
import { RbacProtected } from '@/core/components/RbacProtected';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { nameAfterDelete } from '@/core/hooks/useSelectFirstItem';
import { CloneHuntModal } from '@/Hunts/components/CloneHuntModal';
import { DeleteHuntModal } from '@/Hunts/components/DeleteHuntModal';
import { UpdateHuntDrawer } from '@/Hunts/components/UpdateHuntDrawer';
import { useListHuntsContext } from '@/Hunts/contexts/ListHuntsContext';
import { THuntCreateResponse } from '@/Hunts/hooks/useCreateHunt/types';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { useToggleHuntEnabled } from '@/Hunts/hooks/useToggleHuntEnabled';
import { THuntUpdateResponse } from '@/Hunts/hooks/useUpdateHunt/types';
import {
  IconCopy,
  IconEdit,
  IconPlayerPause,
  IconPlayerPlay,
  IconTrash,
} from '@repo/dfe-icons';
import { useQueryClient } from '@tanstack/react-query';
import { App, Button } from 'antd';

interface HuntDetailActionMenuProps {
  onEditSuccess?: (hunt: THuntUpdateResponse) => void;
  hunt: THuntDetailResponse;
}

const ToggleHuntEnabled = ({
  hunt,
  onSuccess,
}: {
  hunt: THuntDetailResponse;
  onSuccess: (hunt: THuntUpdateResponse) => void;
}) => {
  const { label, turnOn, loading, toggle } = useToggleHuntEnabled({
    hunt,
    onSuccess,
  });
  const Icon = turnOn ? IconPlayerPlay : IconPlayerPause;

  return (
    <RbacProtected action={RbacProtected.rbacActions.hunt_write}>
      <RbacProtected.Unrestricted>
        <Button
          className="flex items-center justify-start"
          type="text"
          icon={<Icon />}
          aria-label={label}
          loading={loading}
          onClick={toggle}
        >
          {label}
        </Button>
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted
        className="justify-start opacity-100"
        tooltip={{ show: true, placement: 'left' }}
      >
        <Button
          className="flex items-center justify-start"
          type="text"
          icon={<Icon />}
          aria-label={label}
          disabled
        >
          {label}
        </Button>
      </RbacProtected.Restricted>
    </RbacProtected>
  );
};

export const HuntDetailActionMenu = ({
  hunt,
  onEditSuccess: onEditSuccessProp,
}: HuntDetailActionMenuProps) => {
  const { notification } = App.useApp();
  const { data, setSelectedHuntName } = useListHuntsContext();

  const queryClient = useQueryClient();

  const onCloneSuccess = (hunt: THuntCreateResponse) => {
    setSelectedHuntName(hunt.name);
    notification.success({
      title: `Hunt ${hunt.display_name || hunt.name} cloned successfully`,
      placement: 'bottomLeft',
    });
  };

  const onDeleteSuccess = () => {
    setSelectedHuntName(nameAfterDelete(data.items, hunt.name));
    notification.success({
      title: `Hunt ${hunt.display_name || hunt.name} deleted successfully`,
      placement: 'bottomLeft',
    });
  };

  const onEditSuccess = (hunt: THuntUpdateResponse) => {
    setSelectedHuntName(hunt.name);

    void queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.hunts.hunt({ name: hunt.name }),
    });

    // The edit drawer raises the success notice itself.
    onEditSuccessProp?.(hunt);
  };

  return (
    <ActionsMenu
      closeOnSelect
      placement="left"
      classNames={{
        menu: 'w-48 p-0',
      }}
    >
      <></>
      <UpdateHuntDrawer
        key="update-hunt"
        hunt={hunt}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconEdit />}
            aria-label="Edit Hunt"
          >
            Edit Hunt
          </Button>
        }
        onSuccess={onEditSuccess}
      />
      <ToggleHuntEnabled
        key="toggle-hunt-enabled"
        hunt={hunt}
        onSuccess={onEditSuccess}
      />
      <CloneHuntModal
        key="clone-hunt"
        hunt={hunt}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconCopy />}
            aria-label="Clone Hunt"
          >
            Clone Hunt
          </Button>
        }
        onSuccess={onCloneSuccess}
      />

      <DeleteHuntModal
        key="delete-hunt"
        hunt={hunt}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconTrash />}
            aria-label="Delete Hunt"
          >
            Delete Hunt
          </Button>
        }
        onSuccess={onDeleteSuccess}
      />
    </ActionsMenu>
  );
};
