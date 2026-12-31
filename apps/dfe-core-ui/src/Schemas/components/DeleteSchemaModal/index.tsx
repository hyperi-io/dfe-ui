import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Tooltip } from '@/core/components/Tooltip';
import { useListSchemasContext } from '@/core/contexts/ListSchemasContext';
import { nameAfterDelete } from '@/core/hooks/useSelectFirstItem';
import { useDeleteSchema } from '@/Schemas/hooks/useDeleteSchema';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

interface DeleteSchemaModalProps {
  schemaPath: string;
  onSuccess?: (schemaPath: string) => void;
}

export const DeleteSchemaModal = ({
  schemaPath,
  onSuccess,
}: DeleteSchemaModalProps) => {
  const [open, setOpen] = useState(false);

  const { data, setSelectedSchema, selectedSchemaPath } =
    useListSchemasContext();
  const { notification } = App.useApp();

  const {
    mutate: deleteSchemaMutation,
    isPending: isDeletingSchema,
    error,
    reset,
  } = useDeleteSchema({
    onSuccess: (response) => {
      setOpen(false);
      // Main still carries the schema, so it stays listed and selected.
      if (response && awaitsReview(response)) {
        announceAwaitingReview(notification, reviewTitle(schemaPath), {
          detail: REVIEW_DETAIL.schemaDelete,
          review: response,
        });
        return;
      }
      onSuccess?.(schemaPath);
      if (selectedSchemaPath === schemaPath) {
        const next = nameAfterDelete(data.items, schemaPath);
        setSelectedSchema({
          schema_path: next,
          schema_version:
            data.items.find((schema) => schema.name === next)?.current ?? null,
        });
      }
    },
  });
  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.schema_delete}>
        <RbacProtected.Unrestricted>
          <Tooltip title={`Delete ${schemaPath}`} destroyOnHidden>
            <Button
              type="default"
              shape="circle"
              size="small"
              loading={isDeletingSchema}
              disabled={isDeletingSchema}
              onClick={() => {
                reset();
                setOpen(true);
              }}
              aria-label={`Delete ${schemaPath}`}
              icon={<IconTrash />}
            />
          </Tooltip>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          tooltip={{ show: true, placement: 'top' }}
          className="opacity-100"
        >
          <span className="bg-white rounded-full">
            <Button
              type="default"
              aria-label={`Delete ${schemaPath}`}
              icon={<IconTrash />}
              disabled
              shape="circle"
              size="small"
            />
          </span>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title={`Delete ${schemaPath}`}
        open={open}
        onCancel={() => {
          if (isDeletingSchema) return;
          setOpen(false);
        }}
        confirmLoading={isDeletingSchema}
        footer={
          <>
            <Button
              loading={isDeletingSchema}
              disabled={isDeletingSchema}
              type="default"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              loading={isDeletingSchema}
              disabled={isDeletingSchema}
              type="primary"
              danger
              onClick={() => deleteSchemaMutation(schemaPath)}
            >
              Delete
            </Button>
          </>
        }
        destroyOnHidden
      >
        <p>Are you sure you want to delete this schema?</p>

        {error && <FormNotification text={error.message} type="error" />}
      </Modal>
    </>
  );
};
