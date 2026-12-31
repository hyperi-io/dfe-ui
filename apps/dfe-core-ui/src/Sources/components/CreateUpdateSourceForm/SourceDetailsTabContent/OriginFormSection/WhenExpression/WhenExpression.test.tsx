import { Form } from '@/core/components/Form';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CreateUpdateSourceFormData } from '@/Sources/components/CreateUpdateSourceForm/sourceForm.schema';
import { TRuleError } from '@/Sources/utils/ingestErrors';
import { render, screen } from '@testing-library/react';
import { FormRule } from 'antd';
import { describe, expect, it } from 'vitest';
import { ExpressionSpan, WhenExpression } from '.';

const { wrapper } = buildTestWrapper().withTheme();

const acceptAll: FormRule = { validator: async () => undefined };

const Refused = ({
  when,
  ruleErrors,
}: {
  when: string;
  ruleErrors: TRuleError[];
}) => {
  const [form] = Form.useForm<CreateUpdateSourceFormData>();
  return (
    <Form form={form} layout="vertical" initialValues={{ when }}>
      <WhenExpression
        form={form}
        formValidation={acceptAll}
        ruleErrors={ruleErrors}
      />
    </Form>
  );
};

describe('WhenExpression refusals', () => {
  it.each([
    {
      when: 'a ==',
      message:
        "Invalid expression: Syntax error: mismatched input '<EOF>' expecting {'[', '{', IDENTIFIER}",
      span: { start: 4, end: 4 },
      shown: 'The expression ends too soon.',
      marked: 'Refused at the end of the expression',
    },
    {
      // The engine names no span here, only the bytes in its text
      when: 'a === 1',
      message:
        "The expression profile can't read this expression: a character cel's grammar has no token for at bytes 4..5",
      span: null,
      shown: "CEL can't read the marked character.",
      marked: 'Refused at: =',
    },
    {
      // Saved trimmed, so the named span starts after the spaces typed
      when: '  lower(a)',
      message: 'regex is not allowed in the expression profile',
      span: { start: 0, end: 5 },
      shown: 'regex is not allowed in the expression profile',
      marked: 'Refused at: lower',
    },
    {
      // The two-byte letter moves the mark if bytes are counted with the spaces
      when: "  a == '\u00e9'@",
      message:
        "The expression profile can't read this expression: a character cel's grammar has no token for at bytes 9..10",
      span: null,
      shown: "CEL can't read the marked character.",
      marked: 'Refused at: @',
    },
    {
      // The save trims the expression, so the engine counts past the leading space
      when: '   a === 1',
      message:
        "The expression profile can't read this expression: a character cel's grammar has no token for at bytes 4..5",
      span: null,
      shown: "CEL can't read the marked character.",
      marked: 'Refused at: =',
    },
    {
      when: ' a ==  ',
      message: 'the expression ends early',
      span: { start: 4, end: 4 },
      shown: 'the expression ends early',
      marked: 'Refused at the end of the expression',
    },
  ])('says "$shown" and marks the span', async ({ shown, marked, ...rest }) => {
    render(
      <Refused
        when={rest.when}
        ruleErrors={[{ field: 'when', message: rest.message, span: rest.span }]}
      />,
      { wrapper },
    );

    expect(await screen.findByText(shown)).toBeInTheDocument();
    expect(screen.getByLabelText(marked)).toBeInTheDocument();
    expect(screen.queryByText(/Syntax error|at bytes/)).not.toBeInTheDocument();
  });
});

describe('ExpressionSpan', () => {
  it('marks the characters the engine stopped at', () => {
    render(
      <ExpressionSpan
        expression="lower(a) == 'b'"
        span={{ start: 0, end: 5 }}
      />,
    );

    expect(screen.getByLabelText('Refused at: lower')).toHaveTextContent(
      'lower',
    );
  });

  it('marks the end of an expression the engine ran out of', () => {
    const expression = "a == 'b' &&";
    render(
      <ExpressionSpan
        expression={expression}
        span={{ start: expression.length, end: expression.length }}
      />,
    );

    expect(
      screen.getByLabelText('Refused at the end of the expression'),
    ).toBeEmptyDOMElement();
  });

  it('keeps a span past the text inside it', () => {
    render(<ExpressionSpan expression="abc" span={{ start: 2, end: 40 }} />);

    expect(screen.getByLabelText('Refused at: c')).toHaveTextContent('c');
  });
});
