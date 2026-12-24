import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IngestRulesScene } from '.';

vi.mock('@/Sources/components/IngestProcedures', () => ({
  IngestProcedures: () => <p>Ingest procedures</p>,
}));

vi.mock('@/core/components/RbacProtected', () => {
  const Show = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  const Hide = () => null;
  return {
    RbacProtected: Object.assign(Show, {
      Unrestricted: Show,
      Restricted: Hide,
      RestrictedRoute: Hide,
      rbacActions: {},
    }),
  };
});

describe('IngestRulesScene', () => {
  it('scrolls the procedures in a box of its own', () => {
    render(<IngestRulesScene />);

    const procedures = screen.getByText('Ingest procedures');

    expect(procedures.closest('.overflow-y-auto')).toHaveClass(
      'absolute',
      'inset-0',
    );
  });
});
