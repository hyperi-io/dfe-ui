export const SavedNote = ({ deleted }: { deleted?: boolean }) => (
  <p role="status" className="m-0 max-w-48 whitespace-normal">
    {deleted ? 'Deleted' : 'Saved'}, waiting for the new list
  </p>
);
