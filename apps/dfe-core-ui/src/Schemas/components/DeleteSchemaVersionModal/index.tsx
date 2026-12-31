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
import { useDeleteSchemaVersion } from '@/Schemas/hooks/useDeleteSchemaVersion';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

interface DeleteSchemaVersionModalProps {
  schemaPath: string;
  version: string;
  onSuccess?: (schemaPath: string) => void;
}

export const DeleteSchemaVersionModal = ({
  schemaPath,
  version,
  onSuccess,
}: DeleteSchemaVersionModalProps) => {
  const [open, setOpen] = useState(false);

  const { setSelectedSchema, selectedSchemaPath, selectedSchemaVersion } =
    useListSchemasContext();

  const { notification } = App.useApp();

  const {
    mutate: deleteSchemaMutation,
    isPending: isDeletingSchema,
    error,
    reset,
  } = useDeleteSchemaVersion({
    onSuccess: (response) => {
      setOpen(false);
      if (response && awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(`${schemaPath} ${version}`),
          { detail: REVIEW_DETAIL.schemaVersionDelete, review: response },
        );
        return;
      }
      notification.success({
        title: 'Schema version deleted successfully',
        description: `${schemaPath} - ${version} has been deleted successfully`,
      });
      onSuccess?.(schemaPath);
      if (
        selectedSchemaPath === schemaPath &&
        selectedSchemaVersion === version
      ) {
        setSelectedSchema({
          schema_path: null,
          schema_version: null,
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
        title={`Delete ${schemaPath} - ${version}`}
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
              onClick={() => deleteSchemaMutation({ schemaPath, version })}
            >
              Delete
            </Button>
          </>
        }
        destroyOnHidden
      >
        <p>Are you sure you want to delete this schema version?</p>

        {error && <FormNotification text={error.message} type="error" />}
      </Modal>
    </>
  );
};
