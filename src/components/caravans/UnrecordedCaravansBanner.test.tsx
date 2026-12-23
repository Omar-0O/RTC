import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UnrecordedCaravansBanner } from './UnrecordedCaravansBanner';
import type { UserRole } from '@/types';
import type { UnrecordedCaravanSummary } from '@/hooks/useUnrecordedCaravans';

let mockRoles: UserRole[] = [];
let mockIsRTL = true;
let mockUnrecorded: UnrecordedCaravanSummary[] = [];

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ roles: mockRoles }),
}));

vi.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({ isRTL: mockIsRTL }),
}));

vi.mock('@/hooks/useUnrecordedCaravans', () => ({
  useUnrecordedCaravans: () => ({
    unrecordedCaravans: mockUnrecorded,
    count: mockUnrecorded.length,
    isLoading: false,
    refetch: vi.fn(),
  }),
}));

describe('UnrecordedCaravansBanner', () => {
  beforeEach(() => {
    mockRoles = [];
    mockIsRTL = true;
    mockUnrecorded = [];
  });

  const renderAt = (pathname = '/supervisor') =>
    render(
      <MemoryRouter initialEntries={[pathname]}>
        <UnrecordedCaravansBanner />
      </MemoryRouter>
    );

  it('renders an alert banner for supervisor (Head of Branch) when a scheduled caravan is unrecorded', () => {
    mockRoles = ['supervisor'];
    mockUnrecorded = [
      {
        id: 'caravan-1',
        name: null,
        type: null,
        location: null,
        date: '2026-12-20',
        status: 'scheduled',
        branch_id: 'branch-1',
      },
    ];

    renderAt('/supervisor');

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText(/توجد قافلة لم يتم تسجيلها بعد/)).toBeInTheDocument();
    const cta = screen.getByRole('link', { name: /استكمال أو إلغاء/ });
    expect(cta).toHaveAttribute('href', '/caravans?status=unrecorded&complete=caravan-1');
  });

  it('renders an alert banner for head_caravans when multiple caravans are unrecorded', () => {
    mockRoles = ['head_caravans'];
    mockUnrecorded = [
      { id: 'c1', name: 'قافلة إطعام', type: 'food_distribution', location: null, date: '2026-12-18', status: 'scheduled', branch_id: 'b1' },
      { id: 'c2', name: null, type: null, location: null, date: '2026-12-21', status: 'scheduled', branch_id: 'b1' },
    ];

    renderAt('/leader');

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText(/توجد 2 قوافل لم يتم تسجيلها بعد/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /استكمال أو إلغاء/ })).toHaveAttribute('href', '/caravans?status=unrecorded');
  });

  it('hides the banner when user is neither supervisor nor head_caravans', () => {
    mockRoles = ['volunteer'];
    mockUnrecorded = [
      { id: 'c1', name: null, type: null, location: null, date: '2026-12-20', status: 'scheduled', branch_id: 'b1' },
    ];

    const { container } = renderAt('/dashboard');
    expect(container).toBeEmptyDOMElement();
  });

  it('hides the banner when already on /caravans or when no caravans are unrecorded', () => {
    mockRoles = ['head_caravans'];
    mockUnrecorded = [
      { id: 'c1', name: null, type: null, location: null, date: '2026-12-20', status: 'scheduled', branch_id: 'b1' },
    ];

    const { container: onCaravans } = renderAt('/caravans');
    expect(onCaravans).toBeEmptyDOMElement();

    mockUnrecorded = [];
    const { container: noPending } = renderAt('/leader');
    expect(noPending).toBeEmptyDOMElement();
  });
});
