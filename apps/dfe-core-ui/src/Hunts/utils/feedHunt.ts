/** The engine keeps this start of a name for the hunts it writes from rule feeds. */
export const isFeedHunt = (name: string) => name.startsWith('feeds_');
