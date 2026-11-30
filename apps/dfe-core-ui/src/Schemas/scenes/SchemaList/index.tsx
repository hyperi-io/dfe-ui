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
import { useEffect } from 'react';

const SchemaListSceneBase = () => {
  const { selectedSchemaPath, setSelectedSchema, data } =
    useListSchemasContext();

  useEffect(() => {
    if (!data || !data.items.length) return;
    if (!selectedSchemaPath) {
      setSelectedSchema({
        schema_path: data.items[0].name,
        schema_version: data.items[0].current,
      });
    }
  }, [data, selectedSchemaPath, setSelectedSchema]);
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
