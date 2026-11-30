'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Splitter } from '@/core/components/Splitter';
import {
  ListSchemasProvider,
  useListSchemasContext,
} from '@/core/contexts/ListSchemasContext';
import { ListSchemaDetail } from '@/Schemas/components/ListSchemaDetail';
import { ListSchemasTree } from '@/Schemas/components/ListSchemasTree';
import type { TSchemaListResponse } from '@/core/hooks/useFetchInfiniteFilteredSchemas/types';
import { useSelectFirstItem } from '@/core/hooks/useSelectFirstItem';
import { useCallback } from 'react';

const SchemaListSceneBase = () => {
  const { setSelectedSchema, data } = useListSchemasContext();
  const selectSchema = useCallback(
    (schema: TSchemaListResponse['items'][number]) =>
      setSelectedSchema({
        schema_path: schema.name,
        schema_version: schema.current,
      }),
    [setSelectedSchema],
  );

  useSelectFirstItem({
    param: 'schema_path',
    first: data.items[0],
    select: selectSchema,
  });
  return (
    <Splitter
      leftPanelContent={<ListSchemasTree />}
      rightPanelContent={<ListSchemaDetail />}
    />
  );
};

export const SchemaListScene = ({
  meta,
}: {
  meta: {
    schemaTypes: string[];
  };
}) => {
  const { schemaTypes } = meta ?? {};
  return (
    <MainContentCard>
      <RbacProtected action={RbacProtected.rbacActions.schema_read}>
        <RbacProtected.Unrestricted>
          <ListSchemasProvider schemaTypes={schemaTypes}>
            <SchemaListSceneBase />
          </ListSchemasProvider>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted>
          <RbacProtected.RestrictedRoute />
        </RbacProtected.Restricted>
      </RbacProtected>
    </MainContentCard>
  );
};
