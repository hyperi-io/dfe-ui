import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  sentForReviewTitle,
} from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';

import { CreateSchemaForm } from '@/core/components/CreateSchemaForm';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ReviewCreateSchemaForm } from '@/core/components/ReviewCreateSchemaForm';
import { getApiErrorSummary } from '@/core/config/api/client';
import {
  CreateSchemaReviewProvider,
  useCreateSchemaReviewContext,
} from '@/core/contexts/CreateSchemaReviewContext';
import { useCreateSchema } from '@/core/hooks/useCreateSchema';
import { TCreateSchemaResponse } from '@/core/hooks/useCreateSchema/types';
import { transformFormDataToRequestBody } from '@/core/hooks/useCreateSchema/useCreateSchema.helpers';
import { CreateSchemaFormData } from '@/core/validationSchemas/CreateSchemaForm/CreateSchemaForm.schema';
import { IconPlus } from '@repo/dfe-icons';
import { App, Button, ConfigProvider } from 'antd';
import { useState } from 'react';

interface CreateSchemaDrawerProps {
  open?: boolean;
  onClose?: () => void;
  onSuccess?: (response: TCreateSchemaResponse) => void;
  /** Takes the held state instead of a notice, for a caller sitting in a form. */
  onHeld?: (response: TCreateSchemaResponse) => void;
}

const CreateSchemaDrawerBase = ({
  open,
  onClose,
  onSuccess,
  onHeld,
}: CreateSchemaDrawerProps) => {
  const [isDrawerVisible, setIsDrawerVisible] = useState<boolean>(
    open ?? false,
  );

  const {
    drawerTitle,
    isReviewing,
    buttonLabel,
    reviewValues,
    handleReview,
    handleReset,
    setFormErrorMessage,
  } = useCreateSchemaReviewContext();

  const { notification } = App.useApp();

  const handleClose = () => {
    setIsDrawerVisible(false);
    handleReset();
    onClose?.();
  };

  const { mutate: createSchema, isPending: isCreatingSchema } = useCreateSchema(
    {
      onSuccess: (response) => {
        handleClose();
        // A held schema is not on main, so there is nothing to select.
        if (awaitsReview(response)) {
          if (onHeld) {
            onHeld(response);
            return;
          }
          const made = response.path ?? 'The new schema';
          announceAwaitingReview(notification, sentForReviewTitle(made), {
            detail: REVIEW_DETAIL.schemaCreate,
            review: response,
          });
          return;
        }
        notification.success({
          title: 'Schema created successfully',
          placement: 'bottomLeft',
        });
        onSuccess?.(response);
      },
      onError: (error) => {
        setFormErrorMessage(getApiErrorSummary(error));
      },
    },
  );

  const handleSubmit = (values: CreateSchemaFormData) => {
    const { requestBody } = transformFormDataToRequestBody(values);
    createSchema(requestBody);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.schema_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="default"
            htmlType="button"
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
            onClick={() => setIsDrawerVisible(true)}
          >
            Add Schema
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true, placement: 'bottom' }}>
          <Button
            type="default"
            htmlType="button"
            disabled
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
            onClick={() => setIsDrawerVisible(true)}
          >
            Add Schema
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title={
          <ConfigProvider componentDisabled={isCreatingSchema}>
            {drawerTitle}
          </ConfigProvider>
        }
        open={isDrawerVisible}
        size="80%"
        onClose={handleClose}
        closable={!isCreatingSchema}
      >
        <div className={isReviewing ? 'hidden' : undefined}>
          <CreateSchemaForm
            buttonLabel={buttonLabel}
            onFinish={handleReview}
            isPending={isCreatingSchema}
            disabledFields={{
              type: true,
              version: true,
            }}
            initialValues={
              reviewValues ?? {
                type: 'model',
                version: '1.0.0',
              }
            }
          />
        </div>
        {isReviewing && (
          <ReviewCreateSchemaForm
            values={reviewValues}
            buttonLabel={buttonLabel}
            onFinish={handleSubmit}
            isPending={isCreatingSchema}
          />
        )}
      </Drawer>
    </>
  );
};

export const CreateSchemaDrawer = (props: CreateSchemaDrawerProps) => {
  return (
    <CreateSchemaReviewProvider>
      <CreateSchemaDrawerBase {...props} />
    </CreateSchemaReviewProvider>
  );
};
