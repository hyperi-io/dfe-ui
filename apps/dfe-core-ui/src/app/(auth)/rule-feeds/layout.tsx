import { Toolbar } from '@/core/components/Toolbar';

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Toolbar>
        <span className="font-semibold text-tertiary">Rule feeds</span>
      </Toolbar>
      {children}
    </>
  );
}
