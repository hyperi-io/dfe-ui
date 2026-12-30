/** The engine's own text, under the sentence that says what to do. */
export const EngineDetail = ({ text }: { text?: string | null }) =>
  text ? (
    <p className="m-0 wrap-anywhere text-foreground/60 dark:text-dark-foreground/60">
      Details: {text}
    </p>
  ) : null;
