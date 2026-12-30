import { RuleFeedsToolbar } from '@/RuleFeeds/components/RuleFeedsToolbar';

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <RuleFeedsToolbar />
      {children}
    </>
  );
}
