import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import EmotionalBalance from './EmotionalBalance';
import * as emotionalBalanceService from '@/services/emotionalBalance.service';
import * as volunteerSearch from '@/utils/volunteerSearch';

const mockUseAuth = vi.fn();
const mockUseLanguage = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => mockUseLanguage(),
}));

vi.mock('@/services/emotionalBalance.service', () => ({
  fetchMyEmotionalBalanceData: vi.fn(),
  createEmotionalBalanceSubmission: vi.fn(),
  deleteEmotionalBalanceSubmission: vi.fn(),
}));

vi.mock('@/utils/volunteerSearch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/volunteerSearch')>();
  return {
    ...actual,
    fetchAllVolunteerProfiles: vi.fn(),
  };
});

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

describe('EmotionalBalance page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLanguage.mockReturnValue({
      language: 'ar',
      isRTL: true,
      t: (key: string) => key,
    });
    vi.mocked(emotionalBalanceService.fetchMyEmotionalBalanceData).mockResolvedValue({
      monthlyCount: 3,
      submissions: [],
    });
    vi.mocked(volunteerSearch.fetchAllVolunteerProfiles).mockResolvedValue([
      {
        id: 'vol-2',
        full_name: 'Omar Hassan',
        full_name_ar: 'عمر حسن',
        phone: '01012345678',
        avatar_url: null,
        email: 'omar@rtc.org',
        branch_id: 'branch-1',
      },
    ]);
    vi.mocked(emotionalBalanceService.createEmotionalBalanceSubmission).mockResolvedValue();
  });

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/emotional-balance']}>
        <Routes>
          <Route path="/emotional-balance" element={<EmotionalBalance />} />
          <Route path="/dashboard" element={<div>Redirected To Dashboard</div>} />
          <Route path="/activity" element={<div>Redirected To Activity</div>} />
        </Routes>
      </MemoryRouter>,
    );

  it('redirects under_follow_up volunteers away from the Emotional Balance page', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'vol-1' },
      profile: { id: 'vol-1', level: 'under_follow_up', is_active: true, branch_id: 'branch-1' },
      isLoading: false,
    });

    renderPage();
    expect(screen.getByText('Redirected To Dashboard')).toBeInTheDocument();
  });

  it('shows monthly target of 10 participations for project_responsible', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'vol-1' },
      profile: {
        id: 'vol-1',
        level: 'project_responsible',
        is_active: true,
        branch_id: 'branch-1',
      },
      isLoading: false,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('الرصيد العاطفي')).toBeInTheDocument();
    });

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('/ 10')).toBeInTheDocument();
    expect(screen.getByText('مشاركات رصيد عاطفي')).toBeInTheDocument();
    expect(screen.getByText('اختار الشخص الي زودت الرصيد العاطفي معاه')).toBeInTheDocument();
    expect(screen.getByText('(عشان نسرق أفكارك الحلوة)')).toBeInTheDocument();
    expect(screen.getByText('إثبات المشاركة (اختياري)')).toBeInTheDocument();
  });

  it('shows monthly target of 20 participations for responsible', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'vol-1' },
      profile: {
        id: 'vol-1',
        level: 'responsible',
        is_active: true,
        branch_id: 'branch-1',
      },
      isLoading: false,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('/ 20')).toBeInTheDocument();
    });
  });

  it('submits an Emotional Balance participation without requiring a proof image', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'vol-1' },
      profile: {
        id: 'vol-1',
        level: 'project_responsible',
        is_active: true,
        branch_id: 'branch-1',
      },
      isLoading: false,
    });

    renderPage();

    await waitFor(() => {
      expect(volunteerSearch.fetchAllVolunteerProfiles).toHaveBeenCalled();
    });

    const combobox = screen.getByRole('combobox');
    fireEvent.click(combobox);

    await waitFor(() => {
      expect(screen.getByText('عمر حسن')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('عمر حسن'));

    const detailsInput = screen.getByLabelText(/تفاصيل عملت إيه/i);
    fireEvent.change(detailsInput, {
      target: { value: 'اتصلت أطمن عليه وبعتله رسالة تشجيع' },
    });

    const submitBtn = screen.getByRole('button', { name: /تسجيل مشاركة رصيد عاطفي/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(emotionalBalanceService.createEmotionalBalanceSubmission).toHaveBeenCalledWith(
        expect.objectContaining({
          volunteerId: 'vol-1',
          recipientVolunteerId: 'vol-2',
          details: 'اتصلت أطمن عليه وبعتله رسالة تشجيع',
          proofUrl: null,
          branchId: 'branch-1',
        }),
      );
    });
  });
});
