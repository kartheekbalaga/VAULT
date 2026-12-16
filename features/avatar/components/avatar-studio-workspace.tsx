'use client';

import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button, Card, useToast } from '@/components/ui';
import type { MeasurementUnit } from '@/features/profiles/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import { prepareWardrobePhoto } from '@/features/wardrobe/image-pipeline';
import { mapWardrobeItemToSlot } from '@/features/outfits/engine/slot-mapper';
import type { SavedOutfit } from '@/features/outfits/types';
import {
  BODY_BUILD_OPTIONS,
  DAILY_LOOKBOOK_QUOTA,
  EXPRESSION_OPTIONS,
  FACE_SHAPE_OPTIONS,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  LOOKBOOK_BACKGROUNDS,
  LOOKBOOK_POSES,
  POSE_OPTIONS,
  REFERENCE_CONSENT_TEXT,
  SKIN_TONE_SWATCHES,
} from '@/features/avatar/constants';
import { cmToFeetInches, kgToLbs } from '@/features/avatar/units';
import type {
  AvatarConfig,
  AvatarExpression,
  AvatarPose,
  AvatarReferencePhoto,
  BodyBuild,
  FaceShape,
  GeneratedImageRecord,
  HairStyle,
  ImageJobRecord,
  ReferencePhotoSlot,
  TryOnSelection,
} from '@/features/avatar/types';
import { cn } from '@/lib/utils';
import { Avatar2DRig } from './avatar-2d-rig';
import { Avatar3DViewer } from './avatar-3d-viewer';

interface AvatarStudioWorkspaceProps {
  profileName: string;
  isChild: boolean;
  allowAiImageGen: boolean;
  measurementUnit: MeasurementUnit;
  initialConfig: AvatarConfig;
  initialReferencePhotos: AvatarReferencePhoto[];
  initialJobs: ImageJobRecord[];
  initialGeneratedImages: GeneratedImageRecord[];
  initialRemainingQuota: number;
  aiAvailable: boolean;
  wardrobeItems: WardrobeItem[];
  savedOutfits: SavedOutfit[];
}

function buildInitialSelection(
  wardrobeItems: WardrobeItem[],
  savedOutfits: SavedOutfit[],
): TryOnSelection {
  const active = wardrobeItems.filter((i) => !i.archived_at && i.status !== 'laundry');
  const firstOutfit = savedOutfits[0];

  const selection: TryOnSelection = {
    top: null,
    bottom: null,
    footwear: null,
    outerwear: null,
    accessory: null,
    belt: null,
    bag: null,
  };

  if (firstOutfit) {
    for (const s of firstOutfit.items) {
      if (!s.item || s.item.archived_at) continue;
      if (s.slot in selection && !selection[s.slot as keyof TryOnSelection]) {
        selection[s.slot as keyof TryOnSelection] = s.item;
      }
    }
    return selection;
  }

  for (const item of active) {
    const slot = mapWardrobeItemToSlot(item);
    if (slot in selection && !selection[slot as keyof TryOnSelection]) {
      selection[slot as keyof TryOnSelection] = item;
    }
  }
  return selection;
}

const PREVIEW_SLOTS: Array<{ key: keyof TryOnSelection; label: string }> = [
  { key: 'top', label: 'Upper Wear' },
  { key: 'bottom', label: 'Lower Wear' },
  { key: 'footwear', label: 'Footwear' },
  { key: 'outerwear', label: 'Outerwear' },
  { key: 'accessory', label: 'Accessory' },
  { key: 'belt', label: 'Belt' },
  { key: 'bag', label: 'Bag' },
];

export function AvatarStudioWorkspace({
  profileName,
  isChild,
  allowAiImageGen,
  measurementUnit,
  initialConfig,
  initialReferencePhotos,
  initialJobs,
  initialGeneratedImages,
  initialRemainingQuota,
  aiAvailable,
  wardrobeItems,
  savedOutfits,
}: AvatarStudioWorkspaceProps) {
  const { pushToast } = useToast();

  const [experienceTab, setExperienceTab] = useState<'2d' | '3d' | 'ai'>('2d');
  const [config, setConfig] = useState<AvatarConfig>(initialConfig);
  const [savingConfig, setSavingConfig] = useState(false);

  const [selection, setSelection] = useState<TryOnSelection>(() =>
    buildInitialSelection(wardrobeItems, savedOutfits),
  );
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>(savedOutfits[0]?.id ?? '');

  // Reference photos & explicit consent
  const [refPhotos, setRefPhotos] = useState<AvatarReferencePhoto[]>(initialReferencePhotos);
  const [uploadConsentChecked, setUploadConsentChecked] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<ReferencePhotoSlot | null>(null);

  // Async image jobs & generated images
  const [jobs, setJobs] = useState<ImageJobRecord[]>(initialJobs);
  const [generatedImages, setGeneratedImages] =
    useState<GeneratedImageRecord[]>(initialGeneratedImages);
  const [remainingQuota, setRemainingQuota] = useState(initialRemainingQuota);
  const [lookbookPose, setLookbookPose] = useState<string>(LOOKBOOK_POSES[0]);
  const [lookbookBg, setLookbookBg] = useState<string>(LOOKBOOK_BACKGROUNDS[0]);
  const [selectedRefId, setSelectedRefId] = useState<string>('');
  const [enqueuingJob, setEnqueuingJob] = useState(false);

  const activeItems = useMemo(
    () => wardrobeItems.filter((i) => !i.archived_at && i.status !== 'laundry'),
    [wardrobeItems],
  );

  const itemsBySlot = useMemo(() => {
    const map: Record<keyof TryOnSelection, WardrobeItem[]> = {
      top: [],
      bottom: [],
      footwear: [],
      outerwear: [],
      accessory: [],
      belt: [],
      bag: [],
    };
    for (const item of activeItems) {
      const slot = mapWardrobeItemToSlot(item);
      if (slot in map) {
        map[slot as keyof TryOnSelection].push(item);
      }
    }
    return map;
  }, [activeItems]);

  const isChildBlocked = isChild && !allowAiImageGen;
  const hasActiveJobs = jobs.some((j) => j.status === 'pending' || j.status === 'processing');

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/avatar/jobs');
        if (!res.ok) return;
        const json = (await res.json()) as {
          jobs?: ImageJobRecord[];
          images?: GeneratedImageRecord[];
          remainingQuota?: number;
        };
        if (json.jobs) setJobs(json.jobs);
        if (json.images) setGeneratedImages(json.images);
        if (typeof json.remainingQuota === 'number') setRemainingQuota(json.remainingQuota);
      } catch {
        // Ignore transient poll errors
      }
    }, 2200);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs]);

  function applySavedOutfit(outfitId: string) {
    setSelectedOutfitId(outfitId);
    const found = savedOutfits.find((o) => o.id === outfitId);
    if (!found) return;
    const next: TryOnSelection = {
      top: null,
      bottom: null,
      footwear: null,
      outerwear: null,
      accessory: null,
      belt: null,
      bag: null,
    };
    for (const slotRow of found.items) {
      if (!slotRow.item || slotRow.item.archived_at) continue;
      if (slotRow.slot in next && !next[slotRow.slot as keyof TryOnSelection]) {
        next[slotRow.slot as keyof TryOnSelection] = slotRow.item;
      }
    }
    setSelection(next);
  }

  async function handleSaveConfig() {
    setSavingConfig(true);
    try {
      const res = await fetch('/api/avatar/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hair_style: config.hair_style,
          hair_color: config.hair_color,
          skin_tone: config.skin_tone,
          face_shape: config.face_shape,
          expression: config.expression,
          pose: config.pose,
          body_build: config.body_build,
          height_cm: config.height_cm,
          weight_kg: config.weight_kg,
          shoulder_width_cm: config.shoulder_width_cm,
          chest_cm: config.chest_cm,
          waist_cm: config.waist_cm,
          hip_cm: config.hip_cm,
        }),
      });
      const json = (await res.json()) as { config?: AvatarConfig; error?: string };
      if (!res.ok || !json.config) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not save avatar settings' });
        return;
      }
      setConfig(json.config);
      pushToast({ tone: 'success', title: 'Avatar configuration saved' });
    } catch {
      pushToast({ tone: 'error', title: 'Network error saving avatar configuration' });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleUploadRefPhoto(slot: ReferencePhotoSlot, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!uploadConsentChecked) {
      pushToast({
        tone: 'error',
        title: 'Consent required',
        description: 'Check the consent box before uploading any personal photograph.',
      });
      e.target.value = '';
      return;
    }

    setUploadingSlot(slot);
    try {
      const prepared = await prepareWardrobePhoto(file);
      const fd = new FormData();
      fd.append('slot', slot);
      fd.append('consentAccepted', 'true');
      fd.append('consentText', REFERENCE_CONSENT_TEXT);
      fd.append(
        'photo',
        new File([prepared.fullBlob], `${slot}.webp`, { type: prepared.mimeType }),
      );

      const res = await fetch('/api/avatar/photos', { method: 'POST', body: fd });
      const json = (await res.json()) as { photos?: AvatarReferencePhoto[]; error?: string };
      if (!res.ok || !json.photos) {
        pushToast({ tone: 'error', title: json.error ?? 'Reference upload failed' });
        return;
      }
      setRefPhotos(json.photos);
      pushToast({ tone: 'success', title: 'Reference photo saved privately' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Invalid photo',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setUploadingSlot(null);
      e.target.value = '';
    }
  }

  async function handleDeleteRefPhoto(photoId: string) {
    const res = await fetch(`/api/avatar/photos?id=${encodeURIComponent(photoId)}`, {
      method: 'DELETE',
    });
    const json = (await res.json()) as { photos?: AvatarReferencePhoto[]; error?: string };
    if (res.ok && json.photos) {
      setRefPhotos(json.photos);
      if (selectedRefId === photoId) setSelectedRefId('');
      pushToast({ tone: 'info', title: 'Reference photo deleted from storage' });
    } else {
      pushToast({ tone: 'error', title: json.error ?? 'Could not delete photo' });
    }
  }

  async function handleEnqueueImageJob() {
    if (isChildBlocked) return;
    setEnqueuingJob(true);
    try {
      const parts = PREVIEW_SLOTS.filter((s) => Boolean(selection[s.key])).map((s) => {
        const item = selection[s.key]!;
        return `${s.label}: ${item.primary_color} ${item.name}`;
      });

      const res = await fetch('/api/avatar/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outfitDescription: parts.join(', ') || 'Minimalist dark editorial ensemble',
          outfitId: selectedOutfitId || null,
          referencePhotoId: selectedRefId || null,
          pose: lookbookPose,
          background: lookbookBg,
        }),
      });

      const json = (await res.json()) as {
        available?: boolean;
        job?: ImageJobRecord;
        remainingQuota?: number;
        notice?: string;
        error?: string;
      };

      if (!res.ok) {
        pushToast({ tone: 'error', title: json.error ?? 'Could not start AI image job' });
        return;
      }

      if (!json.available || !json.job) {
        pushToast({
          tone: 'info',
          title: 'Unavailable',
          description: json.notice ?? 'AI image provider is unavailable.',
        });
        return;
      }

      setJobs((prev) => [json.job!, ...prev]);
      if (typeof json.remainingQuota === 'number') {
        setRemainingQuota(json.remainingQuota);
      }

      if (json.job.status === 'done') {
        const refreshRes = await fetch('/api/avatar/jobs');
        if (refreshRes.ok) {
          const refreshed = (await refreshRes.json()) as {
            jobs?: ImageJobRecord[];
            images?: GeneratedImageRecord[];
          };
          if (refreshed.jobs) setJobs(refreshed.jobs);
          if (refreshed.images) setGeneratedImages(refreshed.images);
        }
        pushToast({ tone: 'success', title: 'AI fashion image ready' });
      } else if (json.job.status === 'failed') {
        pushToast({
          tone: 'error',
          title: 'AI image generation failed',
          description: json.job.error_message ?? 'Provider unavailable.',
        });
      } else {
        pushToast({
          tone: 'info',
          title: 'AI generation job queued',
          description: 'Status updates automatically while processing.',
        });
      }
    } finally {
      setEnqueuingJob(false);
    }
  }

  async function handleRetryJob(jobId: string) {
    const res = await fetch(`/api/avatar/jobs/${jobId}/retry`, { method: 'POST' });
    const json = (await res.json()) as { job?: ImageJobRecord; error?: string };
    if (!res.ok || !json.job) {
      pushToast({ tone: 'error', title: json.error ?? 'Could not retry job' });
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === json.job!.id ? json.job! : j)));
    if (json.job.status === 'done') {
      const refreshRes = await fetch('/api/avatar/jobs');
      if (refreshRes.ok) {
        const refreshed = (await refreshRes.json()) as {
          jobs?: ImageJobRecord[];
          images?: GeneratedImageRecord[];
        };
        if (refreshed.jobs) setJobs(refreshed.jobs);
        if (refreshed.images) setGeneratedImages(refreshed.images);
      }
      pushToast({ tone: 'success', title: 'AI fashion image ready' });
    } else if (json.job.status === 'failed') {
      pushToast({
        tone: 'error',
        title: 'Retry failed',
        description: json.job.error_message ?? 'Provider unavailable.',
      });
    } else {
      pushToast({ tone: 'info', title: 'Job re-queued' });
    }
  }

  async function handleDeleteGeneratedImage(imageId: string) {
    const res = await fetch(`/api/avatar/images/${imageId}`, { method: 'DELETE' });
    if (res.ok) {
      setGeneratedImages((prev) => prev.filter((img) => img.id !== imageId));
      pushToast({ tone: 'info', title: 'AI-generated image deleted from storage' });
    } else {
      pushToast({ tone: 'error', title: 'Could not delete image' });
    }
  }

  const metricHeight = config.height_cm ?? 172;
  const metricWeight = config.weight_kg ?? 68;
  const impHeight = cmToFeetInches(metricHeight);
  const impWeight = kgToLbs(metricWeight);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Avatar Studio
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Avatar Studio
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Three independent avatar experiences sharing your profile identity and wardrobe.
          </p>
        </div>

        <Link href="/try-on">
          <Button>
            <Sparkles className="h-4 w-4" />
            Open Virtual Try-On
          </Button>
        </Link>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Decoupled Avatar Experiences */}
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: '2d', label: 'A. 2D Animated Avatar' },
                { id: '3d', label: 'B. 3D Parametric Avatar' },
                { id: 'ai', label: 'C. AI Fashion Images' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setExperienceTab(tab.id)}
                className={cn(
                  'cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                  experienceTab === tab.id
                    ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Card className="p-6">
            {experienceTab === '2d' ? (
              <div className="space-y-4">
                <div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6">
                  <Avatar2DRig config={config} selection={selection} className="h-[390px] w-full" />
                </div>
                <p className="text-center text-xs text-[var(--text-muted)]">
                  Lightweight animated 2D character using GPU transform &amp; opacity. Reusable on
                  your profile card and outfit previews.
                </p>
              </div>
            ) : null}

            {experienceTab === '3d' ? (
              <Avatar3DViewer config={config} selection={selection} />
            ) : null}

            {experienceTab === 'ai' ? (
              <div className="space-y-6">
                {isChildBlocked ? (
                  <div className="rounded-2xl border border-[var(--status-danger)]/40 bg-[var(--status-danger-soft)] p-5">
                    <div className="flex items-start gap-3">
                      <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-danger)]" />
                      <div>
                        <p className="font-medium text-[var(--text-primary)]">
                          Disabled for Child Profiles
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          AI fashion image generation and face/body reference photo uploads are
                          disabled for <code>child</code> profiles per household privacy rules. 2D
                          and 3D avatar studios remain fully functional.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Provider Availability Status */}
                    {!aiAvailable ? (
                      <div className="rounded-2xl border border-[var(--border-strong)]/50 bg-[var(--accent-champagne-soft)] p-4 text-xs">
                        <p className="font-semibold tracking-wider text-[var(--accent-champagne)] uppercase">
                          Unavailable
                        </p>
                        <p className="mt-1 text-[var(--text-secondary)]">
                          No AI image provider key is configured on the server. Add{' '}
                          <code>GEMINI_API_KEY</code> to <code>.env.local</code> to enable
                          AI-generated fashion images. 2D and 3D avatars remain fully functional.
                        </p>
                      </div>
                    ) : null}

                    {/* Reference Photos Upload with Explicit Consent */}
                    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                      <p className="text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                        Personal Reference Photos (Private Storage)
                      </p>

                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={uploadConsentChecked}
                          onChange={(e) => setUploadConsentChecked(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[var(--accent-champagne)]"
                        />
                        <span>
                          <strong className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
                            Explicit Consent:
                          </strong>{' '}
                          {REFERENCE_CONSENT_TEXT}
                        </span>
                      </label>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {(
                          [
                            { slot: 'front', label: 'Front Photo' },
                            { slot: 'side', label: 'Side Photo' },
                            { slot: 'full_body', label: 'Full-Body Photo' },
                          ] as const
                        ).map(({ slot, label }) => {
                          const existing = refPhotos.find((p) => p.slot === slot);
                          return (
                            <div
                              key={slot}
                              className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                            >
                              <p className="text-xs font-medium">{label}</p>
                              {existing?.signed_url ? (
                                <div className="mt-2 space-y-2">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={existing.signed_url}
                                    alt={label}
                                    className="aspect-[3/4] w-full rounded-lg object-cover"
                                  />
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    className="w-full"
                                    onClick={() => void handleDeleteRefPhoto(existing.id)}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Delete Photo
                                  </Button>
                                </div>
                              ) : (
                                <label
                                  className={cn(
                                    'mt-3 inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs transition-colors',
                                    uploadConsentChecked
                                      ? 'cursor-pointer border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                      : 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-muted)]',
                                  )}
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  <span>{uploadingSlot === slot ? 'Uploading…' : 'Upload'}</span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    disabled={!uploadConsentChecked || uploadingSlot === slot}
                                    onChange={(e) => void handleUploadRefPhoto(slot, e)}
                                    className="sr-only"
                                  />
                                </label>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Generation Controls */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                          Editorial Pose
                        </label>
                        <select
                          value={lookbookPose}
                          onChange={(e) => setLookbookPose(e.target.value)}
                          className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                        >
                          {LOOKBOOK_POSES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                          Background
                        </label>
                        <select
                          value={lookbookBg}
                          onChange={(e) => setLookbookBg(e.target.value)}
                          className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                        >
                          {LOOKBOOK_BACKGROUNDS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {refPhotos.length > 0 ? (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                          Optional Reference Photo
                        </label>
                        <select
                          value={selectedRefId}
                          onChange={(e) => setSelectedRefId(e.target.value)}
                          className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                        >
                          <option value="">Generate from outfit metadata only</option>
                          {refPhotos.map((p) => (
                            <option key={p.id} value={p.id}>
                              Use {p.slot.replace('_', ' ')} reference photo
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-[var(--text-muted)]">
                        Remaining daily usage: {remainingQuota}/{DAILY_LOOKBOOK_QUOTA}
                      </span>
                      <Button
                        isLoading={enqueuingJob}
                        disabled={!aiAvailable || remainingQuota <= 0}
                        onClick={() => void handleEnqueueImageJob()}
                      >
                        <Sparkles className="h-4 w-4" />
                        {aiAvailable ? 'Generate AI Fashion Image' : 'Unavailable'}
                      </Button>
                    </div>

                    {/* Async Job Queue Status */}
                    {jobs.length > 0 ? (
                      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                        <p className="text-xs font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                          Image Generation Queue
                        </p>
                        <div className="space-y-2">
                          {jobs.slice(0, 5).map((job) => (
                            <div
                              key={job.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {job.status === 'done' ? (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success)]" />
                                ) : job.status === 'failed' ? (
                                  <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-danger)]" />
                                ) : (
                                  <Clock className="h-4 w-4 shrink-0 text-[var(--accent-champagne)]" />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-[var(--text-primary)]">
                                    {job.pose} · <span className="uppercase">{job.status}</span>
                                  </p>
                                  {job.error_message ? (
                                    <p className="text-[11px] text-[var(--status-danger)]">
                                      {job.error_message}
                                    </p>
                                  ) : null}
                                </div>
                              </div>

                              {job.status === 'failed' ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => void handleRetryJob(job.id)}
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Retry
                                </Button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {/* Generated Images Gallery (Always labeled AI-generated) */}
                    {generatedImages.length > 0 ? (
                      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                        <h3 className="font-editorial text-2xl font-medium">Generated Lookbook</h3>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {generatedImages.map((img) => (
                            <div
                              key={img.id}
                              className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                            >
                              <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-black/80 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#d4b88c] uppercase">
                                {img.label || 'AI-generated'}
                              </span>
                              {img.signed_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={img.signed_url}
                                  alt="AI-generated fashion look"
                                  loading="lazy"
                                  className="aspect-[3/4] w-full object-cover"
                                />
                              ) : null}
                              <div className="flex items-center justify-between gap-2 p-3 text-xs">
                                <span className="text-[var(--text-muted)]">{img.provider}</span>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => void handleDeleteGeneratedImage(img.id)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
          </Card>

          {/* Shared AvatarConfig Editor */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-medium">
                  Appearance &amp; Proportions
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Persisted privately to your profile (
                  {measurementUnit === 'imperial' ? 'ft-in / lbs' : 'cm / kg'}).
                </p>
              </div>
              <Button size="sm" isLoading={savingConfig} onClick={() => void handleSaveConfig()}>
                <Save className="h-3.5 w-3.5" />
                Save Avatar Profile
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Hairstyle
                </label>
                <select
                  aria-label="Hairstyle"
                  value={config.hair_style}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, hair_style: e.target.value as HairStyle }))
                  }
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                >
                  {HAIR_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Face Shape
                </label>
                <select
                  aria-label="Face Shape"
                  value={config.face_shape}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, face_shape: e.target.value as FaceShape }))
                  }
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                >
                  {FACE_SHAPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Expression
                </label>
                <select
                  aria-label="Expression"
                  value={config.expression}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, expression: e.target.value as AvatarExpression }))
                  }
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                >
                  {EXPRESSION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Pose
                </label>
                <select
                  aria-label="Pose"
                  value={config.pose}
                  onChange={(e) => setConfig((c) => ({ ...c, pose: e.target.value as AvatarPose }))}
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                >
                  {POSE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Height & Weight Sliders */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                    Height
                  </span>
                  <span className="text-[var(--text-primary)]">
                    {measurementUnit === 'imperial'
                      ? `${impHeight.feet}' ${impHeight.inches}"`
                      : `${metricHeight} cm`}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Height slider"
                  min={120}
                  max={215}
                  step={1}
                  value={metricHeight}
                  onChange={(e) => setConfig((c) => ({ ...c, height_cm: Number(e.target.value) }))}
                  className="w-full accent-[var(--accent-champagne)]"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                    Body Weight / Scale
                  </span>
                  <span className="text-[var(--text-primary)]">
                    {measurementUnit === 'imperial' ? `${impWeight} lbs` : `${metricWeight} kg`}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Body weight slider"
                  min={35}
                  max={140}
                  step={1}
                  value={metricWeight}
                  onChange={(e) => setConfig((c) => ({ ...c, weight_kg: Number(e.target.value) }))}
                  className="w-full accent-[var(--accent-champagne)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Body Shape
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BODY_BUILD_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setConfig((c) => ({ ...c, body_build: opt.value as BodyBuild }))
                      }
                      className={cn(
                        'cursor-pointer rounded-xl border py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                        config.body_build === opt.value
                          ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skin Tone & Hair Color */}
              <div>
                <p className="mb-2 text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Skin Tone
                </p>
                <div className="flex flex-wrap gap-2">
                  {SKIN_TONE_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      aria-label={`Skin tone ${sw.label}`}
                      onClick={() => setConfig((c) => ({ ...c, skin_tone: sw.hex }))}
                      className={cn(
                        'h-8 w-8 cursor-pointer rounded-full border-2 transition-transform',
                        config.skin_tone === sw.hex
                          ? 'scale-110 border-[var(--accent-champagne)]'
                          : 'border-transparent',
                      )}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium tracking-[0.14em] text-[var(--text-secondary)] uppercase">
                  Hair Color
                </p>
                <div className="flex flex-wrap gap-2">
                  {HAIR_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      aria-label={`Hair color ${sw.label}`}
                      onClick={() => setConfig((c) => ({ ...c, hair_color: sw.hex }))}
                      className={cn(
                        'h-8 w-8 cursor-pointer rounded-full border-2 transition-transform',
                        config.hair_color === sw.hex
                          ? 'scale-110 border-[var(--accent-champagne)]'
                          : 'border-transparent',
                      )}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Right: Outfit & Garment Layer Previewer */}
        <div className="space-y-5 lg:col-span-5">
          <Card className="p-6">
            <div className="border-b border-[var(--border-subtle)] pb-4">
              <p className="text-[10px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
                Wardrobe Overlay Preview
              </p>
              <h2 className="font-editorial mt-1 text-2xl font-medium">Preview Items on Avatar</h2>
            </div>

            {activeItems.length === 0 ? (
              <div className="py-10 text-center">
                <p className="font-editorial text-2xl">Add pieces in My Vault</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Your uploaded clothing, shoes, and accessories will appear here for avatar
                  visualization.
                </p>
                <Link href="/vault" className="mt-4 inline-block">
                  <Button size="sm" variant="secondary">
                    Open My Vault
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {savedOutfits.length > 0 ? (
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                      Load Saved Outfit
                    </label>
                    <select
                      aria-label="Load saved outfit"
                      value={selectedOutfitId}
                      onChange={(e) => applySavedOutfit(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                    >
                      <option value="">Custom piece selection</option>
                      {savedOutfits.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {PREVIEW_SLOTS.map(({ key, label }) => {
                  const candidates = itemsBySlot[key];
                  const selected = selection[key];
                  return (
                    <div key={key}>
                      <label className="mb-1 block text-[11px] font-medium tracking-[0.16em] text-[var(--text-secondary)] uppercase">
                        {label}
                      </label>
                      <select
                        aria-label={`Select ${label}`}
                        value={selected?.id ?? ''}
                        onChange={(e) => {
                          const found = candidates.find((c) => c.id === e.target.value) ?? null;
                          setSelection((prev) => ({ ...prev, [key]: found }));
                        }}
                        className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)]"
                      >
                        <option value="">None ({candidates.length} available)</option>
                        {candidates.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} ({item.primary_color})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
