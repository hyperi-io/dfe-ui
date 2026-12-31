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
  /** Turns off every action, while the hunt on screen can't be trusted. */
  disabled?: boolean;
}

const ToggleHuntEnabled = ({
  hunt,
  onSuccess,
  disabled,
}: {
  hunt: THuntDetailResponse;
  onSuccess: (hunt: THuntUpdateResponse) => void;
  disabled?: boolean;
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
          disabled={disabled}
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

/** The engine keeps this start of a name for the hunts it writes from rule feeds. */
const FEED_HUNT = 'feeds_';

const HuntActions = ({
  hunt,
  onEditSuccess: onEditSuccessProp,
  disabled,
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

  // A late answer must not move the selection, so an edit leaves it alone.
  const onEditSuccess = (hunt: THuntUpdateResponse) => {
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
            disabled={disabled}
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
        disabled={disabled}
      />
      {!hunt.name.startsWith(FEED_HUNT) && (
        <CloneHuntModal
          key="clone-hunt"
          hunt={hunt}
          trigger={
            <Button
              className="flex items-center justify-start"
              type="text"
              icon={<IconCopy />}
              aria-label="Clone Hunt"
              disabled={disabled}
            >
              Clone Hunt
            </Button>
          }
          onSuccess={onCloneSuccess}
        />
      )}

      <DeleteHuntModal
        key="delete-hunt"
        hunt={hunt}
        trigger={
          <Button
            className="flex items-center justify-start"
            type="text"
            icon={<IconTrash />}
            aria-label="Delete Hunt"
            disabled={disabled}
          >
            Delete Hunt
          </Button>
        }
        onSuccess={onDeleteSuccess}
      />
    </ActionsMenu>
  );
};

/** Keyed by hunt, so no dialog, draft or write in flight carries to the next one. */
export const HuntDetailActionMenu = (props: HuntDetailActionMenuProps) => (
  <HuntActions key={props.hunt.name} {...props} />
);
