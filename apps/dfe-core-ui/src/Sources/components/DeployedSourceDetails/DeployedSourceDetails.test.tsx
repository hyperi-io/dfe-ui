import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeployedSourceDetails } from '.';

// Ace needs a real browser.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => <textarea aria-label="editor" />,
}));

const { wrapper } = buildTestWrapper().withTheme();

describe('DeployedSourceDetails', () => {
  it('reports a refused deploy instead of the success of the one before', () => {
    render(
      <DeployedSourceDetails
        data={{
          source_name: 'syslog',
          version: '1.0.0',
          dry_run: false,
          applied: true,
          create_table: '',
          statements_applied: 0,
          review_required: false,
          refused: 'ClickHouse did not take the access rules',
        }}
        isPending={false}
        error={null}
      />,
      { wrapper },
    );

    expect(
      screen.getByText('The last deploy was rejected'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('ClickHouse did not take the access rules'),
    ).toBeInTheDocument();
    expect(screen.getByText('By an earlier deploy')).toBeInTheDocument();
    expect(
      screen.queryByText(/Successfully applied changes/),
    ).not.toBeInTheDocument();
  });
});
