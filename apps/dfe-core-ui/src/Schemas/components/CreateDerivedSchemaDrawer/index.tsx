import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  sentForReviewTitle,
} from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { getApiErrorSummary } from '@/core/config/api/client';
import { useCreateDerivedSchema } from '@/Schemas/hooks/useCreateDerivedSchema';
import { TCreateDerivedSchemaResponse } from '@/Schemas/hooks/useCreateDerivedSchema/types';
import { transformFormDataToRequestBody } from '@/Schemas/hooks/useCreateDerivedSchema/useCreateDerivedSchema.helpers';
import { CreateDerivedSchemaFormData } from '@/Schemas/validationSchemas/CreateDerivedSchemaForm.schema';
import { IconPlus } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';
import { CreateDerivedSchemaForm } from './CreateDerivedSchemaForm';

interface CreateDerivedSchemaDrawerProps {
  open?: boolean;
  onClose?: () => void;
  onSuccess?: (response: TCreateDerivedSchemaResponse) => void;
}

const TRIGGER_LABEL = 'Add Derived Schema';

export const CreateDerivedSchemaDrawer = ({
  open,
  onClose,
  onSuccess,
}: CreateDerivedSchemaDrawerProps) => {
  const [isDrawerVisible, setIsDrawerVisible] = useState<boolean>(
    open ?? false,
  );
  const [errorMessage, setErrorMessage] = useState<ReturnType<
    typeof getApiErrorSummary
  > | null>(null);

  const { notification } = App.useApp();

  const handleClose = () => {
    setIsDrawerVisible(false);
    setErrorMessage(null);
    onClose?.();
  };

  const { mutate: createDerivedSchema, isPending } = useCreateDerivedSchema({
    onSuccess: (response) => {
      handleClose();
      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          sentForReviewTitle(response.path),
          {
            detail: REVIEW_DETAIL.schemaCreate,
            review: response,
          },
        );
        return;
      }
      notification.success({
        title: 'Derived schema created successfully',
        placement: 'bottomLeft',
      });
      onSuccess?.(response);
    },
    onError: (error) => {
      setErrorMessage(getApiErrorSummary(error));
    },
  });

  const handleSubmit = (values: CreateDerivedSchemaFormData) => {
    createDerivedSchema(transformFormDataToRequestBody(values));
  };

  return (
    <>
      <RbacProtected
        // The form offers the schemas it can derive from, so it needs the read too.
        action={[
          RbacProtected.rbacActions.schema_read,
          RbacProtected.rbacActions.schema_write,
        ]}
        requireAll
      >
        <RbacProtected.Unrestricted>
          <Button
            type="default"
            htmlType="button"
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
            onClick={() => setIsDrawerVisible(true)}
          >
            {TRIGGER_LABEL}
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true, placement: 'bottom' }}>
          <Button
            type="default"
            htmlType="button"
            disabled
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
          >
            {TRIGGER_LABEL}
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title="Create Derived Schema"
        open={isDrawerVisible}
        size="80%"
        onClose={handleClose}
        closable={!isPending}
      >
        <CreateDerivedSchemaForm
          isPending={isPending}
          errorMessage={errorMessage}
          onFinish={handleSubmit}
          onValuesChange={() => setErrorMessage(null)}
        />
      </Drawer>
    </>
  );
};
