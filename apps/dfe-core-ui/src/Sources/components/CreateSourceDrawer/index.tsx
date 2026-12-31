import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import {
  CreateUpdateSourceForm,
  CreateUpdateSourceFormData,
} from '@/Sources/components/CreateUpdateSourceForm';
import { useListSourcesContext } from '@/Sources/contexts/ListSourcesContext';
import { useCreateSource } from '@/Sources/hooks/useCreateSource';
import {
  announceAwaitingReview,
  awaitsReview,
} from '@/core/components/AwaitingReview';
import { transformSourceFormDataToRequestBody } from '@/Sources/utils/transformSourceData/transformSourceFormDataToRequestBody';
import { announceNotApplied } from '@/Sources/utils/announceNotApplied';
import { IconPlus } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

export const CreateSourceDrawer = ({
  open,
  onClose,
}: {
  open?: boolean;
  onClose?: () => void;
}) => {
  const title = 'Add Source';
  // The app's holder, so a notice outlives this drawer.
  const { notification: api } = App.useApp();
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const { setSelectedSource } = useListSourcesContext();
  const {
    mutate: createSourceMutation,
    isPending,
    error,
    reset: resetCreateSource,
  } = useCreateSource({
    onSuccess: (response) => {
      if (awaitsReview(response)) {
        setIsDrawerVisible(false);
        announceAwaitingReview(api, `${response.source} awaiting review`, {
          detail: `${response.source} is saved on a review branch. It is added once the review is merged.`,
          review: response,
        });
        return;
      }
      setSelectedSource({
        source_name: response.source,
        source_version: response.current,
      });
      setIsDrawerVisible(false);
      api.success({
        title: 'Source created successfully',
        placement: 'bottomLeft',
      });
      announceNotApplied(api, response);
    },
  });
  const handleCreateSource = (values: CreateUpdateSourceFormData) => {
    const transformedValues = transformSourceFormDataToRequestBody(values);
    createSourceMutation(transformedValues);
  };
  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.source_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="default"
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
            onClick={() => {
              resetCreateSource();
              setIsDrawerVisible(true);
            }}
          >
            {title}
          </Button>
        </RbacProtected.Unrestricted>
      </RbacProtected>

      <Drawer
        title={title}
        open={isDrawerVisible}
        size="60%"
        onClose={handleClose}
        closable={!isPending}
        classNames={{ body: 'pt-0' }}
      >
        <CreateUpdateSourceForm
          onFinish={handleCreateSource}
          onValuesChange={resetCreateSource}
          isPending={isPending}
          error={error}
          buttonLabel={title}
        />
      </Drawer>
    </>
  );
};
