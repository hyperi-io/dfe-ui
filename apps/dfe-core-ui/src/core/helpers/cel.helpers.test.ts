import { describe, expect, it } from 'vitest';
import { plainCelRefusal } from './cel.helpers';

const EXPECTING =
  "expecting {'[', '{', '(', '.', '-', '!', 'true', 'false', 'null', NUM_FLOAT, IDENTIFIER}";
const syntax = (detail: string) =>
  `Invalid expression: Syntax error: ${detail}`;
const PROFILE = "The expression profile can't read this expression:";
const NO_TOKEN = `${PROFILE} a character cel's grammar has no token for`;
const UNKNOWN_FUNCTION = "Function 'nope()' is not in the expression profile.";
// The engine's own words, as scalo's rule check writes them
const RESERVED_IF = `Invalid expression: reserved identifier: if\nSyntax error: mismatched input 'a' expecting {<EOF>, '==', '!=', 'in', '<', '<=', '>=', '>', '&&', '||', '[', '.', '-', '?', '+', '*', '/', '%'}`;
const RESERVED_VAR = `Invalid expression: reserved identifier: var\nSyntax error: extraneous input 'x' expecting <EOF>`;
const RESERVED_RETURN = `Invalid expression: reserved identifier: return\nSyntax error: extraneous input 'a' expecting <EOF>`;
const TWO_FAULTS = `Invalid expression: Syntax error: extraneous input '==' expecting {'[', '{', '(', '.', '-', '!', 'true', 'false', 'null', NUM_FLOAT, NUM_INT, NUM_UINT, STRING, BYTES, IDENTIFIER}\nSyntax error: missing ')' at '<EOF>'`;

describe('plainCelRefusal', () => {
  it.each([
    {
      expression: 'a ==',
      refused: syntax(`mismatched input '<EOF>' ${EXPECTING}`),
      shown: 'The expression ends too soon.',
    },
    {
      expression: '(a == 1',
      refused: syntax("missing ')' at '<EOF>'"),
      shown: 'The expression ends too soon: ) is missing.',
    },
    {
      expression: 'f(a b)',
      refused: syntax("missing ',' at 'b'"),
      shown: ', is missing before b.',
    },
    {
      expression: "f(a 'b')",
      refused: syntax("missing ',' at ''b''"),
      shown: ", is missing before 'b'.",
    },
    {
      expression: "a 'b' c",
      refused: syntax("no viable alternative at input ''b' c'"),
      shown: "'b' c is not expected here.",
    },
    {
      expression: 'a == 1)',
      refused: syntax("extraneous input ')' expecting <EOF>"),
      shown: ') is not expected here.',
    },
    {
      expression: "a == 'x' 'y'",
      refused: syntax("mismatched input ''y'' expecting <EOF>"),
      shown: "'y' is not expected here.",
    },
    {
      expression: 'a..b == 1',
      refused: syntax("no viable alternative at input '..'"),
      shown: '.. is not expected here.',
    },
    {
      expression: 'true ? 1',
      refused: `Invalid expression: Incomplete \`ExprContext\` for \`_?_:_\` expression!\nSyntax error: mismatched input '<EOF>' expecting {':'}`,
      shown: 'The expression ends too soon.',
    },
    {
      expression: 'a',
      refused: syntax('something the parser has not said before'),
      shown: 'The expression has a syntax error.',
    },
    {
      expression: 'if a == 1',
      refused: RESERVED_IF,
      shown: 'reserved identifier: if',
    },
    {
      expression: 'var x',
      refused: RESERVED_VAR,
      shown: 'reserved identifier: var',
    },
    {
      expression: 'return a',
      refused: RESERVED_RETURN,
      shown: 'reserved identifier: return',
    },
    {
      expression: 'a == == b && (c',
      refused: TWO_FAULTS,
      shown: '== is not expected here.',
    },
  ])('says "$shown" for $expression', ({ expression, refused, shown }) => {
    expect(plainCelRefusal(refused, expression)).toEqual({
      message: shown,
      span: null,
    });
  });

  it.each([
    {
      expression: 'a === 1',
      refused: `${NO_TOKEN} at bytes 4..5`,
      shown: "CEL can't read the marked character.",
      marked: '=',
    },
    {
      expression: "a == 'x",
      refused: `${PROFILE} a string literal with no closing quote at bytes 5..7`,
      shown: 'A string is missing its closing quote.',
      marked: "'x",
    },
    {
      // Two bytes of UTF-8 ahead of the fault, one code unit
      expression: "a == 'é' @",
      refused: `${NO_TOKEN} at bytes 10..11`,
      shown: "CEL can't read the marked character.",
      marked: '@',
    },
  ])(
    'marks $marked in $expression',
    ({ expression, refused, shown, marked }) => {
      const { message, span } = plainCelRefusal(refused, expression);

      expect(message).toBe(shown);
      expect(expression.slice(span?.start, span?.end)).toBe(marked);
    },
  );

  it.each([UNKNOWN_FUNCTION, 'regex is not allowed in the expression profile'])(
    'leaves another refusal as written: %s',
    (refused) => {
      expect(plainCelRefusal(refused, 'nope(a)')).toEqual({
        message: refused,
        span: null,
      });
    },
  );
});
