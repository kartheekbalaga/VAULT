'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  Heart,
  Layers,
  Lock,
  LogOut,
  Moon,
  Sparkles,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { useTheme } from '@/lib/theme/theme-provider';
import { cn } from '@/lib/utils';
import { Button, Input, Modal, useToast } from '@/components/ui';
import { ProfileAvatar } from '@/features/profiles/components/profile-avatar';
import { ROLE_LABELS } from '@/features/profiles/constants';
import type { FamilyProfile } from '@/features/profiles/types';

interface AppShellProps {
  profiles: FamilyProfile[];
  activeProfile: FamilyProfile | null;
  householdName: string;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: '/vault', label: 'My Vault', icon: Layers },
  { href: '/studio', label: 'Outfit Studio', icon: Sparkles },
  { href: '/favorites', label: 'Favorites', icon: Heart },
  { href: '/avatar', label: 'Avatar Studio', icon: User },
];

export function AppShell({ profiles, activeProfile, householdName, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { pushToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [pinTarget, setPinTarget] = useState<FamilyProfile | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  async function switchToProfile(profile: FamilyProfile, pin?: string) {
    setSwitching(true);
    setPinError(null);
    try {
      const res = await fetch('/api/profiles/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, pin }),
      });
      const json = (await res.json()) as { activeProfile?: FamilyProfile; error?: string };
      if (!res.ok || !json.activeProfile) {
        const msg = json.error ?? 'Could not switch profile';
        if (pinTarget) {
          setPinError(msg);
        } else {
          pushToast({ tone: 'error', title: msg });
        }
        return;
      }
      setMenuOpen(false);
      setPinTarget(null);
      setPinInput('');
      pushToast({ tone: 'success', title: `Switched to ${json.activeProfile.name}` });
      router.refresh();
    } catch {
      pushToast({ tone: 'error', title: 'Could not switch profile' });
    } finally {
      setSwitching(false);
    }
  }

  function handleSelectFromMenu(profile: FamilyProfile) {
    if (profile.id === activeProfile?.id) {
      setMenuOpen(false);
      return;
    }
    if (profile.has_pin) {
      setMenuOpen(false);
      setPinTarget(profile);
      setPinInput('');
      setPinError(null);
      return;
    }
    void switchToProfile(profile);
  }

  async function handleSignOut() {
    try {
      await fetch('/api/profiles/select', { method: 'DELETE' });
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } catch {
      pushToast({ tone: 'error', title: 'Could not sign out' });
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] pb-20 text-[var(--text-primary)] md:pb-0">
      {/* Desktop & Tablet Header */}
      <header
        className="sticky top-0 z-40 border-b border-[var(--border-subtle)] backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-glass)' }}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <Link href="/vault" className="flex items-center gap-3">
            <span className="font-editorial flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] text-base text-[var(--accent-champagne)]">
              V
            </span>
            <div className="leading-none">
              <span className="font-editorial text-lg tracking-[0.26em] text-[var(--text-primary)]">
                VAULT
              </span>
              <p className="hidden text-[10px] tracking-[0.14em] text-[var(--text-muted)] uppercase sm:block">
                {householdName}
              </p>
            </div>
          </Link>

          {/* Primary Navigation (Desktop & Tablet) */}
          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium tracking-[0.12em] uppercase transition-colors',
                    active
                      ? 'bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Theme Toggle + Active Profile Switcher */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-label="Switch family profile"
                className="flex cursor-pointer items-center gap-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 pr-3 pl-1.5 text-left transition-colors hover:border-[var(--border-strong)]"
              >
                {activeProfile ? (
                  <>
                    <ProfileAvatar
                      avatarKey={activeProfile.avatar_key}
                      accentColor={activeProfile.accent_color}
                      name={activeProfile.name}
                      size="sm"
                    />
                    <span className="max-w-[96px] truncate text-xs font-medium text-[var(--text-primary)] sm:max-w-[140px]">
                      {activeProfile.name}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-elevated)]">
                      <Users className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
                    </span>
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Select Profile
                    </span>
                  </>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </button>

              {menuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    aria-hidden="true"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-2xl">
                    <div className="px-3 py-2">
                      <p className="text-[10px] tracking-[0.2em] text-[var(--text-muted)] uppercase">
                        Switch Family Profile
                      </p>
                    </div>

                    <div className="max-h-60 space-y-1 overflow-y-auto">
                      {profiles.map((p) => {
                        const isCurrent = p.id === activeProfile?.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSelectFromMenu(p)}
                            className={cn(
                              'flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors',
                              isCurrent
                                ? 'bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                                : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]',
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <ProfileAvatar
                                avatarKey={p.avatar_key}
                                accentColor={p.accent_color}
                                name={p.name}
                                size="sm"
                              />
                              <span className="truncate font-medium">{p.name}</span>
                            </span>
                            <span className="flex items-center gap-1.5 text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
                              {p.has_pin ? <Lock className="h-3 w-3" /> : null}
                              {ROLE_LABELS[p.role]}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="my-2 border-t border-[var(--border-subtle)]" />

                    <Link
                      href="/profiles"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs tracking-wider text-[var(--text-secondary)] uppercase transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Manage Profiles
                    </Link>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs tracking-wider text-[var(--status-danger)] uppercase transition-colors hover:bg-[var(--status-danger-soft)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">{children}</main>

      {/* Mobile Bottom Navigation (375px / <768px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border-subtle)] backdrop-blur-md md:hidden"
        style={{ backgroundColor: 'var(--bg-glass)' }}
      >
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] tracking-wider uppercase transition-colors',
                active ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-secondary)]',
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label.replace(' Studio', '')}</span>
            </Link>
          );
        })}
      </nav>

      {/* PIN Challenge Modal when switching from header */}
      <Modal
        open={Boolean(pinTarget)}
        onClose={() => setPinTarget(null)}
        title={pinTarget ? `Unlock ${pinTarget.name}` : 'Enter PIN'}
        description="Enter this profile's 4-digit PIN to switch."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pinTarget) {
              void switchToProfile(pinTarget, pinInput);
            }
          }}
          className="space-y-4"
        >
          <Input
            label="4-Digit PIN"
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            placeholder="••••"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            error={pinError ?? undefined}
          />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setPinTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={switching} disabled={pinInput.length !== 4}>
              Switch Profile
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
