import { Button } from 'antd';
import type { ReactNode } from 'react';

export const TextLink = ({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) => (
  // Ant Design's own dark link colour is under 4.5:1 on a dark surface.
  <Button
    type="link"
    className="h-auto! p-0! text-left whitespace-normal! dark:text-link"
    onClick={onClick}
  >
    {children}
  </Button>
);
