/** Names how much of a commit the engine took. */
export const outcomeTitle = (promoted: number, asked: number) =>
  promoted
    ? `Only ${promoted} of ${asked} fields were promoted`
    : 'No fields were promoted';
