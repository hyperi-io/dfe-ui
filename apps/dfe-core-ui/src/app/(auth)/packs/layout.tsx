import { Toolbar } from '@/core/components/Toolbar';

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Toolbar>
        <span className="grow font-semibold text-tertiary">Packs</span>
      </Toolbar>
      {children}
    </>
  );
}
