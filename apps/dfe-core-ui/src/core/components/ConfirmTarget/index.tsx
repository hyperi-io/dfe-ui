/** The object a confirm dialog acts on, in full, breaking a long name rather than running off the dialog. */
export const ConfirmTarget = ({ name }: { name: string }) => (
  <p className="mb-3 font-medium break-words">{name}</p>
);
