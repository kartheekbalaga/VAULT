'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button, Card, CardContent, Input, Modal, useToast } from '@/components/ui';
import type { FamilyProfile, HouseholdAccount } from '@/features/profiles/types';

interface PrivacyWorkspaceProps {
  authenticated: boolean;
  account: HouseholdAccount | null;
  activeProfile: FamilyProfile | null;
  profilesCount: number;
}

export function PrivacyWorkspace({
  authenticated,
  account,
  activeProfile,
  profilesCount,
}: PrivacyWorkspaceProps) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [exportingScope, setExportingScope] = useState<'profile' | 'account' | null>(null);
  const [confirmProfileDeleteOpen, setConfirmProfileDeleteOpen] = useState(false);
  const [confirmAccountDeleteOpen, setConfirmAccountDeleteOpen] = useState(false);
  const [accountDeletePhrase, setAccountDeletePhrase] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function handleExport(scope: 'profile' | 'account') {
    setExportingScope(scope);
    try {
      const res = await fetch(`/api/account/export?scope=${scope}`);
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        pushToast({ tone: 'error', title: errJson.error ?? 'Export failed' });
        return;
      }
      const text = await res.text();
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vault-${scope}-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        tone: 'success',
        title: `Exported ${scope === 'profile' ? 'active profile' : 'household account'} JSON`,
        description: 'Includes all database records and private storage file paths.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'Could not export data' });
    } finally {
      setExportingScope(null);
    }
  }

  async function handleDeleteActiveProfile() {
    if (!activeProfile) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/profiles/${activeProfile.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { removedFiles?: number; error?: string };
      if (!res.ok) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not delete profile' });
        return;
      }
      setConfirmProfileDeleteOpen(false);
      pushToast({
        tone: 'info',
        title: `Deleted "${activeProfile.name}"`,
        description: `Removed profile rows and ${json.removedFiles ?? 0} stored file(s).`,
      });
      router.push('/profiles');
      router.refresh();
    } catch {
      pushToast({ tone: 'error', title: 'Network error deleting profile' });
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteAccount() {
    if (accountDeletePhrase.trim() !== 'DELETE') return;
    setDeleting(true);
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const json = (await res.json()) as {
        deleted?: boolean;
        removedFilesCount?: number;
        error?: string;
      };
      if (!res.ok || !json.deleted) {
        pushToast({ tone: 'error', title: json.error ?? 'Account deletion failed' });
        return;
      }
      setConfirmAccountDeleteOpen(false);
      pushToast({
        tone: 'info',
        title: 'Household account deleted',
        description: `Removed all profiles and ${json.removedFilesCount ?? 0} storage file(s).`,
      });
      router.push('/login');
      router.refresh();
    } catch {
      pushToast({ tone: 'error', title: 'Network error deleting account' });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            Transparency & Ownership
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium sm:text-5xl">
            Privacy &amp; Data Control
          </h1>
        </div>
        <Link href={authenticated ? '/vault' : '/login'}>
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            {authenticated ? 'Back to My Vault' : 'Back to Login'}
          </Button>
        </Link>
      </div>

      {/* Plain-Language Privacy Disclosures */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-[var(--accent-champagne)]">
              <Lock className="h-4 w-4" />
              <h2 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">
                Photos &amp; Storage Isolation
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Every garment photo, thumbnail, avatar reference photo, and generated image is stored
              in <strong>private Supabase Storage buckets</strong> (<code>wardrobe-photos</code>{' '}
              and <code>avatar-assets</code>) under your profile ID and accessed only through
              time-limited signed URLs. Row Level Security guarantees other profiles and households
              cannot view or edit your files.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Face or body reference photos in Avatar Studio always require an explicit checkbox
              consent timestamp and can be deleted cleanly from Storage at any time.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-[var(--accent-champagne)]">
              <Sparkles className="h-4 w-4" />
              <h2 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">
                Optional AI &amp; Deterministic Rules
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Core wardrobe management, outfit recommendations, analytics, calendar planning, and
              2D/3D avatars run deterministically with zero external AI calls. When an administrator
              enables server-side <code>GEMINI_API_KEY</code>, only the specific image or prompt you
              submit for auto-tagging or lookbook generation is sent over HTTPS.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Child profiles have AI lookbook generation disabled by default. Style learning in My
              Style uses transparent counting/weighting and can be paused, reset, or deleted.
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardContent className="space-y-2 p-6">
            <div className="flex items-center gap-2 text-[var(--accent-champagne)]">
              <ShieldCheck className="h-4 w-4" />
              <h2 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">
                What Data VAULT Stores
              </h2>
            </div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--text-secondary)]">
              <li>Household email (Supabase Auth), household name, and unit/currency defaults.</li>
              <li>Family profiles, avatar choices, and optional salted scrypt 4-digit PIN hashes.</li>
              <li>Wardrobe item metadata, optional purchase prices, and photo storage paths.</li>
              <li>Saved outfits, variations, collections, wear history, calendar dates, and feedback.</li>
              <li>Location coordinates are never stored — only queried in-memory if you click Check Local Weather.</li>
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Data Export & Deletion Controls (Authenticated Only) */}
      {authenticated && account ? (
        <Card elevated>
          <CardContent className="space-y-6 p-6">
            <div>
              <p className="text-xs tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
                Self-Service Controls
              </p>
              <h2 className="font-editorial mt-1 text-3xl font-medium">
                Export or Delete Your Data
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Household: <strong>{account.household_name}</strong> ({profilesCount} profile
                {profilesCount === 1 ? '' : 's'})
                {activeProfile ? ` · Active profile: ${activeProfile.name}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={!activeProfile}
                isLoading={exportingScope === 'profile'}
                onClick={() => void handleExport('profile')}
              >
                <Download className="h-4 w-4" />
                Export Active Profile JSON
              </Button>
              <Button
                type="button"
                variant="secondary"
                isLoading={exportingScope === 'account'}
                onClick={() => void handleExport('account')}
              >
                <Download className="h-4 w-4" />
                Export Full Household Account JSON
              </Button>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5">
              <p className="mb-3 text-xs font-medium tracking-[0.14em] text-[var(--status-danger)] uppercase">
                Permanent Deletion
              </p>
              <div className="flex flex-wrap gap-3">
                {activeProfile ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmProfileDeleteOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Active Profile ({activeProfile.name})
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setAccountDeletePhrase('');
                    setConfirmAccountDeleteOpen(true);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Entire Household Account
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Modal
        open={confirmProfileDeleteOpen}
        onClose={() => setConfirmProfileDeleteOpen(false)}
        title={`Delete Profile "${activeProfile?.name ?? ''}"?`}
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            This permanently deletes this profile&rsquo;s wardrobe items, outfits, collections,
            calendar plans, style preferences, avatar settings, and all stored images from Supabase
            Storage.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmProfileDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={deleting}
              onClick={() => void handleDeleteActiveProfile()}
            >
              Delete Profile Permanently
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmAccountDeleteOpen}
        onClose={() => setConfirmAccountDeleteOpen(false)}
        title="Delete Entire Household Account?"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            This permanently erases your household account, all {profilesCount} family profile(s),
            all database records, and all uploaded Storage files across every profile. Type{' '}
            <strong>DELETE</strong> below to confirm.
          </p>
          <Input
            label="Confirmation"
            placeholder="Type DELETE"
            value={accountDeletePhrase}
            onChange={(e) => setAccountDeletePhrase(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmAccountDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={accountDeletePhrase.trim() !== 'DELETE'}
              isLoading={deleting}
              onClick={() => void handleDeleteAccount()}
            >
              Erase Everything
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
