import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AssociatedRulesTab } from '.';

const { wrapper } = buildTestWrapper().withTheme();

describe('AssociatedRulesTab', () => {
  it.each([
    {
      rule: 'a title that differs',
      stored: { display_name: 'Brute force', severity: 'high' },
      shows: ['Brute force', 'brute_force'],
      mark: 'Severity: high',
    },
    {
      rule: 'a title equal to the file name',
      stored: { display_name: 'brute_force', severity: 'low' },
      shows: ['brute_force'],
      mark: 'Severity: low',
    },
    {
      rule: 'no title',
      stored: { display_name: null, severity: 'critical' },
      shows: ['brute_force'],
      mark: 'Severity: critical',
    },
    {
      rule: 'no severity',
      stored: { display_name: 'Brute force', severity: null },
      shows: ['Brute force', 'brute_force'],
      mark: null,
    },
    {
      rule: 'a severity the console does not know',
      stored: { display_name: null, severity: 'informational' },
      shows: ['brute_force'],
      mark: 'Severity: informational',
    },
  ])('names a rule with $rule', ({ stored, shows, mark }) => {
    render(
      <AssociatedRulesTab
        rules={[{ rule_name: 'brute_force', fault: '', ...stored }]}
      />,
      { wrapper },
    );

    expect(
      screen
        .getAllByText(/^(Brute force|brute_force)$/)
        .map((line) => line.textContent),
    ).toEqual(shows);
    expect(
      screen
        .queryAllByRole('img', { name: /^Severity:/ })
        .map((tag) => tag.getAttribute('aria-label')),
    ).toEqual(mark ? [mark] : []);
  });

  it('links a rule named create to its detail', () => {
    render(
      <AssociatedRulesTab rules={[{ rule_name: 'create', fault: '' }]} />,
      { wrapper },
    );

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/rules?name=create',
    );
  });
});
