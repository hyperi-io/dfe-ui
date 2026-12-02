import { type RefObject, useEffect, useId } from 'react';

// Fields, buttons and links keep their own Enter.
const OWNS_ENTER = 'input, textarea, select, button, a, [role="combobox"]';

// The surface a form sits in, whose own buttons keep their Enter too.
const SURFACE = '.ant-modal-wrap, .ant-drawer-content-wrapper';

// A modal focuses its own close button when it opens, so Enter there submits too. Escape closes.
const CLOSE_BUTTON = '.ant-modal-close, .ant-drawer-close, [data-drawer-close]';

// Another dialog, such as the discard warning, keeps its own Enter.
const OTHER_DIALOG = '[role="dialog"], [data-clickaway-card]';

// Open surfaces in the order they opened, so only the topmost answers Enter.
const open: string[] = [];

/** While `enabled`, Enter anywhere submits the form in `container`, as Enter in one of its fields does. */
export const useSubmitOnEnter = ({
  container,
  enabled,
}: {
  container: RefObject<HTMLElement | null>;
  enabled: boolean;
}) => {
  const id = useId();

  useEffect(() => {
    if (!enabled) return;
    open.push(id);
    const submit = (event: KeyboardEvent) => {
      const area = container.current;
      const target = event.target;
      if (
        event.key !== 'Enter' ||
        event.isComposing ||
        open.at(-1) !== id ||
        !area ||
        !(target instanceof Element)
      ) {
        return;
      }
      // A form shown inline in a page leaves Enter to the page.
      const surface = area.closest(SURFACE);
      if (!surface) return;
      const ownedElsewhere = surface.contains(target)
        ? target.closest(OWNS_ENTER) && !target.closest(CLOSE_BUTTON)
        : target.closest(OTHER_DIALOG);
      if (ownedElsewhere) return;
      const form =
        area instanceof HTMLFormElement ? area : area.querySelector('form');
      // A disabled submit button means a save is already in flight.
      const save = form?.querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );
      if (!form || save?.disabled) return;
      event.preventDefault();
      form.requestSubmit(save ?? undefined);
    };
    document.addEventListener('keydown', submit);
    return () => {
      document.removeEventListener('keydown', submit);
      open.splice(open.indexOf(id), 1);
    };
  }, [container, enabled, id]);
};
