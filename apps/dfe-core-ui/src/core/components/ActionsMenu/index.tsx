import { cn } from '@/core/utils/style';
import { IconMenu2, IconX } from '@repo/dfe-icons';
import { Button } from 'antd';
import {
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

interface ActionsMenuProps {
  children: React.ReactNode;
  classNames?: {
    container?: string;
    trigger?: string;
    menu?: string;
  };
  placement?: 'bottom-right' | 'left';
  destroyOnHidden?: boolean;
  /** For a menu of actions: pressing one closes it. */
  closeOnSelect?: boolean;
  disabled?: boolean;
}

const getPlacementStyles = (placement: ActionsMenuProps['placement']) => {
  switch (placement) {
    case 'left':
      return 'top-0 translate-x-[-102%]';
    case 'bottom-right':
      return 'top-10 right-0';
  }
};

/**
 *
 * @param children - The children to render in the menu.
 * @param classNames - The class names to apply to the menu.
 * @param placement - The placement of the menu.
 * @param destroyOnHidden - Whether to destroy the menu when it is hidden. Leave it off where the menu holds a dialog, which would be destroyed with it.
 * @param closeOnSelect - Whether pressing a button in the menu closes it.
 * @returns A button that opens the menu when clicked.
 */

export const ActionsMenu = ({
  children,
  classNames,
  placement = 'bottom-right',
  destroyOnHidden = false,
  closeOnSelect = false,
  disabled = false,
}: ActionsMenuProps) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // The hidden panel keeps its children, so a dialog open from it stays.
  if (disabled && isMenuOpen) setIsMenuOpen(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) {
        return;
      }
      setIsMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (menuRef.current?.contains(document.activeElement)) {
        triggerRef.current?.focus();
      }
      setIsMenuOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleSelect = ({
    target,
    currentTarget,
  }: ReactMouseEvent<HTMLDivElement>) => {
    // A dialog's clicks bubble here through its portal, from outside this panel's DOM.
    if (!(target instanceof Element) || !currentTarget.contains(target)) {
      return;
    }
    // A locked action's overlay only opens its reason, which closing would hide.
    if (!target.closest('button:not([data-restricted-reason])')) {
      return;
    }
    // Focused first, so the dialog hands focus back to the trigger and not to a hidden button.
    triggerRef.current?.focus();
    setIsMenuOpen(false);
  };

  return (
    <div
      className={cn('ml-auto relative', classNames?.container)}
      ref={menuRef}
    >
      <Button
        ref={triggerRef}
        type="default"
        // Icon-only, so the name has to be given: without it the menu holding
        // Edit, Clone and Delete announces as "button" and has no locator.
        aria-label={isMenuOpen ? 'Close actions' : 'Actions'}
        aria-expanded={isMenuOpen}
        icon={isMenuOpen ? <IconX /> : <IconMenu2 />}
        onClick={() => setIsMenuOpen(!isMenuOpen)}
        disabled={disabled}
        className={classNames?.trigger}
      />
      {(isMenuOpen || !destroyOnHidden) && (
        <div
          className={cn(
            // Alignment
            'absolute z-100',
            getPlacementStyles(placement),
            // Card styling
            'w-96 bg-background dark:bg-dark-background border border-foreground/10 dark:border-dark-foreground/10 p-4 rounded-md shadow-md',
            // Layout
            'flex flex-col',
            !isMenuOpen && !destroyOnHidden && 'hidden',
            classNames?.menu,
          )}
          onClick={closeOnSelect ? handleSelect : undefined}
        >
          {children}
        </div>
      )}
    </div>
  );
};
