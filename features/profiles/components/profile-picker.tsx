'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Check,
  Lock,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Settings2,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { useTheme } from '@/lib/theme/theme-provider';
import { Button, Input, Modal, useToast } from '@/components/ui';
import { ACCENT_PRESETS, AVATAR_PRESETS, ROLE_LABELS } from '@/features/profiles/constants';
import type {
  CurrencyCode,
  FamilyProfile,
  HouseholdAccount,
  MeasurementUnit,
  ProfileRole,
  TempUnit,
} from '@/features/profiles/types';
import { ProfileAvatar } from './profile-avatar';

interface ProfilePickerProps {
  initialAccount: HouseholdAccount;
  initialProfiles: FamilyProfile[];
  initialActiveProfileId: string | null;
  userEmail: string;
}

interface FormState {
  name: string;
  role: ProfileRole;
  avatar_key: string;
  accent_color: string;
  pin: string;
  clear_pin: boolean;
  allow_ai_image_gen: boolean;
  allow_external_sharing: boolean;
}

const DEFAULT_FORM: FormState = {
  name: '',
  role: 'member',
  avatar_key: 'silhouette-1',
  accent_color: '#D4B88C',
  pin: '',
  clear_pin: false,
  allow_ai_image_gen: true,
  allow_external_sharing: false,
};

export function ProfilePicker({
  initialAccount,
  initialProfiles,
  initialActiveProfileId,
  userEmail,
}: ProfilePickerProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { pushToast } = useToast();

  const [account, setAccount] = useState<HouseholdAccount>(initialAccount);
  const [profiles, setProfiles] = useState<FamilyProfile[]>(initialProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(initialActiveProfileId);

  const [manageMode, setManageMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<FamilyProfile | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [savingProfile, setSavingProfile] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FamilyProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [pinTarget, setPinTarget] = useState<FamilyProfile | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  const [householdOpen, setHouseholdOpen] = useState(false);
  const [householdName, setHouseholdName] = useState(account.household_name);
  const [tempUnit, setTempUnit] = useState<TempUnit>(account.default_temp_unit);
  const [measurementUnit, setMeasurementUnit] = useState<MeasurementUnit>(
    account.default_measurement_unit,
  );
  const [currency, setCurrency] = useState<CurrencyCode>(account.default_currency);
  const [savingHousehold, setSavingHousehold] = useState(false);

  function openCreateModal() {
    setEditingProfile(null);
    setForm({
      ...DEFAULT_FORM,
      role: profiles.length === 0 ? 'admin' : 'member',
    });
    setEditorOpen(true);
  }

  function openEditModal(profile: FamilyProfile) {
    setEditingProfile(profile);
    setForm({
      name: profile.name,
      role: profile.role,
      avatar_key: profile.avatar_key,
      accent_color: profile.accent_color,
      pin: '',
      clear_pin: false,
      allow_ai_image_gen: profile.allow_ai_image_gen,
      allow_external_sharing: profile.allow_external_sharing,
    });
    setEditorOpen(true);
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      pushToast({ tone: 'error', title: 'Name is required' });
      return;
    }

    if (form.pin.trim() && !/^\d{4}$/.test(form.pin.trim())) {
      pushToast({ tone: 'error', title: 'PIN must be exactly 4 digits' });
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        name: trimmedName,
        role: form.role,
        avatar_key: form.avatar_key,
        accent_color: form.accent_color,
        pin: form.pin.trim() || undefined,
        clear_pin: editingProfile ? form.clear_pin : false,
        allow_ai_image_gen: form.role === 'child' ? form.allow_ai_image_gen : true,
        allow_external_sharing: form.allow_external_sharing,
      };

      const res = await fetch(
        editingProfile ? `/api/profiles/${editingProfile.id}` : '/api/profiles',
        {
          method: editingProfile ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );

      const json = (await res.json()) as { profile?: FamilyProfile; error?: string };
      if (!res.ok || !json.profile) {
        pushToast({
          tone: 'error',
          title: 'Could not save profile',
          description: json.error ?? 'Please check your input and try again.',
        });
        return;
      }

      const saved = json.profile;
      if (editingProfile) {
        setProfiles((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        pushToast({ tone: 'success', title: `${saved.name} updated` });
      } else {
        setProfiles((prev) => [...prev, saved]);
        pushToast({ tone: 'success', title: `${saved.name} added to your Family Vault` });
      }
      setEditorOpen(false);
    } catch {
      pushToast({ tone: 'error', title: 'Network error while saving profile' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/profiles/${deleteTarget.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { deletedId?: string; error?: string };
      if (!res.ok) {
        pushToast({ tone: 'error', title: 'Delete failed', description: json.error });
        return;
      }

      setProfiles((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      if (activeProfileId === deleteTarget.id) {
        setActiveProfileId(null);
      }
      pushToast({ tone: 'info', title: `${deleteTarget.name} removed` });
      setDeleteTarget(null);
    } catch {
      pushToast({ tone: 'error', title: 'Failed to delete profile' });
    } finally {
      setDeleting(false);
    }
  }

  async function selectProfile(profile: FamilyProfile, pin?: string) {
    setSelectingId(profile.id);
    setPinError(null);
    try {
      const res = await fetch('/api/profiles/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, pin }),
      });
      const json = (await res.json()) as { activeProfile?: FamilyProfile; error?: string };

      if (!res.ok || !json.activeProfile) {
        const errText = json.error ?? 'Could not open profile';
        if (pinTarget) {
          setPinError(errText);
        } else {
          pushToast({ tone: 'error', title: errText });
        }
        return;
      }

      setActiveProfileId(json.activeProfile.id);
      setPinTarget(null);
      setPinInput('');
      pushToast({
        tone: 'success',
        title: `Entered ${json.activeProfile.name}'s Vault`,
      });
      router.replace('/vault');
      router.refresh();
    } catch {
      pushToast({ tone: 'error', title: 'Unable to activate profile' });
    } finally {
      setSelectingId(null);
    }
  }

  function handleCardClick(profile: FamilyProfile) {
    if (manageMode) {
      openEditModal(profile);
      return;
    }
    if (profile.has_pin) {
      setPinTarget(profile);
      setPinInput('');
      setPinError(null);
      return;
    }
    void selectProfile(profile);
  }

  async function handleSaveHousehold(e: FormEvent) {
    e.preventDefault();
    setSavingHousehold(true);
    try {
      const res = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          household_name: householdName.trim() || 'Family Vault',
          default_temp_unit: tempUnit,
          default_measurement_unit: measurementUnit,
          default_currency: currency,
        }),
      });
      const json = (await res.json()) as { account?: HouseholdAccount; error?: string };
      if (!res.ok || !json.account) {
        pushToast({ tone: 'error', title: 'Update failed', description: json.error });
        return;
      }
      setAccount(json.account);
      setHouseholdOpen(false);
      pushToast({ tone: 'success', title: 'Household preferences updated' });
    } catch {
      pushToast({ tone: 'error', title: 'Could not save household settings' });
    } finally {
      setSavingHousehold(false);
    }
  }

  async function handleSignOut() {
    try {
      await fetch('/api/profiles/select', { method: 'DELETE' });
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.replace('/login');
      router.refresh();
    } catch {
      pushToast({ tone: 'error', title: 'Could not sign out' });
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Minimal Luxury Top Bar */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-editorial flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-lg text-[var(--accent-champagne)]">
            V
          </span>
          <div>
            <span className="font-editorial text-xl tracking-[0.26em] text-[var(--text-primary)]">
              VAULT
            </span>
            <p className="text-[11px] tracking-[0.14em] text-[var(--text-muted)] uppercase">
              {account.household_name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setHouseholdOpen(true)}
            aria-label="Household preferences"
            className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs tracking-wider text-[var(--text-secondary)] uppercase transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Units</span>
          </button>

          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </Button>
        </div>
      </header>

      {/* Main Profile Stage */}
      <main className="mx-auto flex max-w-5xl flex-col items-center px-5 pt-8 pb-20 sm:px-8 sm:pt-14">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <p className="text-xs tracking-[0.26em] text-[var(--accent-champagne)] uppercase">
            {userEmail}
          </p>
          <h1 className="font-editorial mt-3 text-4xl font-medium tracking-tight sm:text-6xl">
            {manageMode ? 'Manage Family Profiles' : 'Who is dressing today?'}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--text-secondary)] sm:text-base">
            {manageMode
              ? 'Update names, roles, curated accents, or optional 4-digit PIN locks.'
              : 'Select a private profile to enter your isolated digital wardrobe and atelier.'}
          </p>
        </motion.div>

        {/* Netflix-style Animated Grid */}
        <div className="mt-12 grid w-full grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
          {profiles.map((profile, idx) => {
            const isActive = profile.id === activeProfileId;
            return (
              <motion.div
                key={profile.id}
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.42,
                  delay: Math.min(idx * 0.06, 0.36),
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{ y: -4, scale: 1.02 }}
                className="group relative"
              >
                <button
                  type="button"
                  disabled={selectingId === profile.id}
                  onClick={() => handleCardClick(profile)}
                  className="flex w-full cursor-pointer flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-7 text-center transition-colors duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:ring-2 focus-visible:ring-[var(--accent-champagne)] focus-visible:outline-none"
                  style={{
                    boxShadow: isActive ? `0 0 0 1px ${profile.accent_color}` : undefined,
                  }}
                >
                  <ProfileAvatar
                    avatarKey={profile.avatar_key}
                    accentColor={profile.accent_color}
                    name={profile.name}
                    avatarPreview={profile.avatar_preview}
                    size="lg"
                    className="group-hover:scale-105"
                  />

                  <span className="font-editorial mt-5 text-2xl font-medium text-[var(--text-primary)]">
                    {profile.name}
                  </span>

                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                      {profile.is_child ? (
                        <Shield className="h-2.5 w-2.5 text-[var(--accent-champagne)]" />
                      ) : null}
                      {ROLE_LABELS[profile.role]}
                    </span>
                    {profile.has_pin ? (
                      <span
                        title="PIN protected"
                        className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-[var(--accent-champagne)]"
                      >
                        <Lock className="h-2.5 w-2.5" />
                      </span>
                    ) : null}
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-champagne-soft)] px-2 py-0.5 text-[10px] tracking-wider text-[var(--accent-champagne)] uppercase">
                        Active
                      </span>
                    ) : null}
                  </div>
                </button>

                {manageMode ? (
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(profile)}
                      aria-label={`Edit ${profile.name}`}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(profile)}
                      aria-label={`Delete ${profile.name}`}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-3 py-1.5 text-xs text-[var(--status-danger)] transition-colors hover:bg-[var(--status-danger)] hover:text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                ) : null}
              </motion.div>
            );
          })}

          {/* Add Family Profile Tile */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.42,
              delay: Math.min(profiles.length * 0.06, 0.36),
              ease: [0.22, 1, 0.36, 1],
            }}
            whileHover={{ y: -4, scale: 1.02 }}
          >
            <button
              type="button"
              onClick={openCreateModal}
              className="flex h-full min-h-[228px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 px-4 py-7 text-center transition-colors duration-200 hover:bg-[var(--bg-elevated)] focus-visible:ring-2 focus-visible:ring-[var(--accent-champagne)] focus-visible:outline-none"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--accent-champagne)]">
                <Plus className="h-6 w-6" />
              </span>
              <span className="font-editorial mt-5 text-xl font-medium text-[var(--text-primary)]">
                Add Member
              </span>
              <span className="mt-1 text-xs text-[var(--text-muted)]">Create isolated space</span>
            </button>
          </motion.div>
        </div>

        {/* Toggle Manage Mode */}
        {profiles.length > 0 ? (
          <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant={manageMode ? 'primary' : 'secondary'}
              onClick={() => setManageMode((prev) => !prev)}
            >
              {manageMode ? (
                <>
                  <Check className="h-4 w-4" />
                  Done Managing
                </>
              ) : (
                <>
                  <Pencil className="h-4 w-4" />
                  Manage Profiles
                </>
              )}
            </Button>
          </div>
        ) : null}
      </main>

      {/* Create / Edit Profile Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingProfile ? `Edit ${editingProfile.name}` : 'New Family Profile'}
        description="Each member keeps an independent wardrobe, measurements, and saved looks."
      >
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <Input
            label="Member Name"
            placeholder="e.g. Aarav, Meera, Dad"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            maxLength={40}
            required
          />

          {/* Role Selection */}
          <div>
            <p className="mb-2 text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Profile Role
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['admin', 'member', 'child'] as ProfileRole[]).map((roleOption) => {
                const selected = form.role === roleOption;
                return (
                  <button
                    key={roleOption}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        role: roleOption,
                        allow_ai_image_gen: roleOption === 'child' ? false : true,
                      }))
                    }
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-xs font-medium tracking-wider uppercase transition-colors ${
                      selected
                        ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {ROLE_LABELS[roleOption]}
                  </button>
                );
              })}
            </div>
            {form.role === 'child' ? (
              <p className="mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                Marks <code className="text-[var(--text-primary)]">is_child = true</code> and sets
                restricted defaults (
                <code className="text-[var(--text-primary)]">allow_ai_image_gen = false</code>,{' '}
                <code className="text-[var(--text-primary)]">allow_external_sharing = false</code>)
                for upcoming phases.
              </p>
            ) : null}
          </div>

          {/* Avatar Placeholder Selection */}
          <div>
            <p className="mb-2 text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Atelier Avatar Emblem
            </p>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {AVATAR_PRESETS.map((preset) => {
                const selected = form.avatar_key === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, avatar_key: preset.key }))}
                    title={preset.label}
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-2.5 transition-colors ${
                      selected
                        ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <ProfileAvatar
                      avatarKey={preset.key}
                      accentColor={form.accent_color}
                      name={form.name || 'V'}
                      size="sm"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color */}
          <div>
            <p className="mb-2 text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
              Accent Finish
            </p>
            <div className="flex flex-wrap gap-2.5">
              {ACCENT_PRESETS.map((swatch) => {
                const selected = form.accent_color === swatch.value;
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, accent_color: swatch.value }))}
                    aria-label={swatch.label}
                    title={swatch.label}
                    className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 transition-transform ${
                      selected ? 'scale-110 border-[var(--text-primary)]' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: swatch.value }}
                  >
                    {selected ? <Check className="h-4 w-4 text-[#0c0c0e]" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional 4-digit PIN */}
          <div className="space-y-2">
            <Input
              label={
                editingProfile?.has_pin
                  ? 'Replace 4-Digit PIN (Optional)'
                  : '4-Digit PIN Lock (Optional)'
              }
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={form.pin}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  pin: e.target.value.replace(/\D/g, '').slice(0, 4),
                  clear_pin: false,
                }))
              }
              hint="Hashed server-side. Leave blank to keep existing setting."
            />
            {editingProfile?.has_pin ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={form.clear_pin}
                  onChange={(e) => setForm((f) => ({ ...f, clear_pin: e.target.checked, pin: '' }))}
                  className="accent-[var(--accent-champagne)]"
                />
                Remove existing PIN lock
              </label>
            ) : null}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingProfile}>
              {editingProfile ? 'Save Changes' : 'Create Profile'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Family Profile?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? Any future personal wardrobe records linked to this profile will also be removed.`
            : ''
        }
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button type="button" variant="danger" isLoading={deleting} onClick={handleConfirmDelete}>
            Delete Profile
          </Button>
        </div>
      </Modal>

      {/* PIN Challenge Modal */}
      <Modal
        open={Boolean(pinTarget)}
        onClose={() => setPinTarget(null)}
        title={pinTarget ? `Unlock ${pinTarget.name}` : 'Enter PIN'}
        description="Enter this profile's 4-digit PIN to activate the workspace."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pinTarget) {
              void selectProfile(pinTarget, pinInput);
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
            <Button type="submit" isLoading={Boolean(selectingId)} disabled={pinInput.length !== 4}>
              Unlock Profile
            </Button>
          </div>
        </form>
      </Modal>

      {/* Household Units & Preferences Modal */}
      <Modal
        open={householdOpen}
        onClose={() => setHouseholdOpen(false)}
        title="Household Preferences"
        description="Configure your family vault name and regional measurement units."
      >
        <form onSubmit={handleSaveHousehold} className="space-y-4">
          <Input
            label="Household Vault Name"
            value={householdName}
            onChange={(e) => setHouseholdName(e.target.value)}
            maxLength={80}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Temperature
              </label>
              <select
                value={tempUnit}
                onChange={(e) => setTempUnit(e.target.value as TempUnit)}
                className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="C">Celsius (°C)</option>
                <option value="F">Fahrenheit (°F)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Measurements
              </label>
              <select
                value={measurementUnit}
                onChange={(e) => setMeasurementUnit(e.target.value as MeasurementUnit)}
                className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="metric">Metric (cm / kg)</option>
                <option value="imperial">Imperial (ft-in / lbs)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setHouseholdOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingHousehold}>
              Save Preferences
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
