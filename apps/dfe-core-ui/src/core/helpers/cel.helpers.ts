/** A stretch of an expression in UTF-16 code units, as a JavaScript string indexes it. */
export type TExpressionSpan = { start: number; end: number };

const END = '<EOF>';

/** The CEL parser lists every token it would have taken, which tells a user nothing. */
const syntaxProblem = (detail: string) => {
  const missing = /missing '(.+?)' at '(.+?)'/.exec(detail);
  if (missing) {
    const [, wanted, found] = missing;
    return found === END
      ? `The expression ends too soon: ${wanted} is missing.`
      : `${wanted} is missing before ${found}.`;
  }
  const unexpected =
    /(?:mismatched input|extraneous input|no viable alternative at input|token recognition error at:) '(.*?)'(?: |$)/m.exec(
      detail,
    );
  if (!unexpected) return 'The expression has a syntax error.';
  return unexpected[1] === END
    ? 'The expression ends too soon.'
    : `${unexpected[1]} is not expected here.`;
};

/** Some refusals count in UTF-8 bytes, which only match the text while it is ASCII. */
const fromBytes = (
  text: string,
  start: number,
  end: number,
): TExpressionSpan => {
  const bytes = new TextEncoder().encode(text);
  const unitsBefore = (count: number) =>
    new TextDecoder().decode(bytes.slice(0, count)).length;
  return { start: unitsBefore(start), end: unitsBefore(end) };
};

/**
 * A CEL refusal in plain words, with the span to mark where only its text names one.
 *
 * A message of any other kind comes back as it was written.
 */
export const plainCelRefusal = (
  message: string,
  expression: string,
): { message: string; span: TExpressionSpan | null } => {
  const bytes = / at bytes (\d+)\.\.(\d+)$/.exec(message);
  const span = bytes
    ? fromBytes(expression, Number(bytes[1]), Number(bytes[2]))
    : null;

  if (message.includes('Syntax error:')) {
    return { message: syntaxProblem(message), span };
  }
  if (message.includes('a string literal with no closing quote')) {
    return { message: 'A string is missing its closing quote.', span };
  }
  if (message.includes("a character cel's grammar has no token for")) {
    return { message: "CEL can't read the marked character.", span };
  }
  return { message, span };
};
