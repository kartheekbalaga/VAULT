import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider } from '@/components/ui';
import { ProfilePicker } from '@/features/profiles/components/profile-picker';
import type { FamilyProfile, HouseholdAccount } from '@/features/profiles/types';

const pushMock = vi.fn();
const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

const mockAccount: HouseholdAccount = {
  id: 'acct-1',
  owner_user_id: 'user-1',
  household_name: 'Sharma Atelier',
  default_temp_unit: 'C',
  default_measurement_unit: 'metric',
  default_currency: 'INR',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const mockProfiles: FamilyProfile[] = [
  {
    id: 'prof-1',
    account_id: 'acct-1',
    name: 'Karthik',
    role: 'admin',
    is_child: false,
    avatar_key: 'silhouette-1',
    accent_color: '#D4B88C',
    has_pin: false,
    allow_ai_image_gen: true,
    allow_external_sharing: false,
    temp_unit: null,
    measurement_unit: null,
    currency: null,
    is_shared_default: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'prof-2',
    account_id: 'acct-1',
    name: 'Meera',
    role: 'member',
    is_child: false,
    avatar_key: 'silhouette-3',
    accent_color: '#C2C6CF',
    has_pin: false,
    allow_ai_image_gen: true,
    allow_external_sharing: false,
    temp_unit: null,
    measurement_unit: null,
    currency: null,
    is_shared_default: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'prof-3',
    account_id: 'acct-1',
    name: 'Aarav',
    role: 'child',
    is_child: true,
    avatar_key: 'silhouette-5',
    accent_color: '#8EA29B',
    has_pin: false,
    allow_ai_image_gen: false,
    allow_external_sharing: false,
    temp_unit: null,
    measurement_unit: null,
    currency: null,
    is_shared_default: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

describe('ProfilePicker (3+ profiles & management)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  it('renders 3 profiles and switches to selected profile', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ activeProfile: mockProfiles[1] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <ToastProvider>
          <ProfilePicker
            initialAccount={mockAccount}
            initialProfiles={mockProfiles}
            initialActiveProfileId={mockProfiles[0].id}
            userEmail="family@vault.local"
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText('Karthik')).toBeInTheDocument();
    expect(screen.getByText('Meera')).toBeInTheDocument();
    expect(screen.getByText('Aarav')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /meera/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/profiles/select',
        expect.objectContaining({
          method: 'POST',
        }),
      );
      expect(replaceMock).toHaveBeenCalledWith('/vault');
    });
  });

  it('requires confirmation before deleting a profile', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <ProfilePicker
            initialAccount={mockAccount}
            initialProfiles={mockProfiles}
            initialActiveProfileId={null}
            userEmail="family@vault.local"
          />
        </ToastProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /manage profiles/i }));
    fireEvent.click(screen.getByRole('button', { name: /delete aarav/i }));

    expect(screen.getByText(/delete family profile\?/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete profile/i })).toBeInTheDocument();
  });
});
