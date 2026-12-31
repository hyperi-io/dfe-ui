import { createContext } from 'react';

/** Lets a form in a drawer report an edit, so closing the drawer warns only when there is something to lose. */
export const DrawerChangeContext = createContext<(() => void) | null>(null);

/** Tells a drawer that stays open on its result that what was typed is saved. */
export const DrawerSavedContext = createContext<(() => void) | null>(null);
