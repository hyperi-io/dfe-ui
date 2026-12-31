import { RbacProtected } from '@/core/components/RbacProtected';
import { useHyperdxUrl } from '@/core/contexts/HyperdxContext';
import { IconPlus } from '@repo/dfe-icons';
import { Button } from 'antd';
import { useRouter } from 'next/navigation';

/** Shown where Search is set up, to a user who may add rules. */
export const ButtonLinkSavedSearch = ({
  target = '_self',
}: {
  target?: '_blank' | '_self';
}) => {
  const router = useRouter();
  const searchUrl = useHyperdxUrl();
  if (!searchUrl) return null;
  return (
    <RbacProtected action={RbacProtected.rbacActions.rule_write}>
      <RbacProtected.Unrestricted>
        <Button
          type="primary"
          icon={<IconPlus />}
          onClick={() => {
            if (target === '_blank') {
              window.open(
                '/observe/search/list',
                '_blank',
                'noopener,noreferrer',
              );
              return;
            }
            router.push('/observe/search/list');
          }}
        >
          Add Rule from Search
        </Button>
      </RbacProtected.Unrestricted>
    </RbacProtected>
  );
};
