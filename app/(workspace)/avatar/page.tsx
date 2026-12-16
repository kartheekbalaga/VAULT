import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import { getImageGenerator } from '@/lib/ai/gemini-image-gen';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { listSavedOutfitsForProfile } from '@/features/outfits/server';
import { DAILY_LOOKBOOK_QUOTA } from '@/features/avatar/constants';
import {
  countImageJobsLast24h,
  getAvatarConfigForProfile,
  listGeneratedImagesForProfile,
  listImageJobsForProfile,
  listReferencePhotosForProfile,
} from '@/features/avatar/server';
import { AvatarStudioWorkspace } from '@/features/avatar/components/avatar-studio-workspace';

export const metadata = {
  title: 'Avatar Studio',
};

export const dynamic = 'force-dynamic';

export default async function AvatarStudioPage() {
  const ctx = await requireActiveWardrobeContext();

  if (!ctx) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <Card elevated className="border-[var(--border-strong)]/40">
          <CardContent className="flex flex-col items-center p-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--accent-champagne)]">
              <Users className="h-6 w-6" />
            </span>
            <h1 className="font-editorial mt-5 text-4xl font-medium">Select a Family Profile</h1>
            <p className="mt-3 max-w-md text-sm text-[var(--text-secondary)]">
              Avatar Studio is strictly scoped to each family member&rsquo;s <code>profile_id</code>
              . Choose a profile first.
            </p>
            <Link href="/profiles" className="mt-7">
              <Button>
                Go to Profile Switcher
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const wardrobeItems = await listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id);
  const [savedOutfits, avatarConfig, referencePhotos, jobs, generatedImages, usedCount] =
    await Promise.all([
      listSavedOutfitsForProfile(ctx.supabase, ctx.activeProfile.id, wardrobeItems),
      getAvatarConfigForProfile(ctx.supabase, ctx.activeProfile.id),
      listReferencePhotosForProfile(ctx.supabase, ctx.activeProfile.id),
      listImageJobsForProfile(ctx.supabase, ctx.activeProfile.id),
      listGeneratedImagesForProfile(ctx.supabase, ctx.activeProfile.id),
      countImageJobsLast24h(ctx.supabase, ctx.activeProfile.id),
    ]);

  const measurementUnit =
    ctx.activeProfile.measurement_unit ?? ctx.account.default_measurement_unit;
  const aiAvailable = getImageGenerator().isEnabled();

  return (
    <AvatarStudioWorkspace
      profileName={ctx.activeProfile.name}
      isChild={ctx.activeProfile.is_child}
      allowAiImageGen={ctx.activeProfile.allow_ai_image_gen}
      measurementUnit={measurementUnit}
      initialConfig={avatarConfig}
      initialReferencePhotos={referencePhotos}
      initialJobs={jobs}
      initialGeneratedImages={generatedImages}
      initialRemainingQuota={Math.max(0, DAILY_LOOKBOOK_QUOTA - usedCount)}
      aiAvailable={aiAvailable}
      wardrobeItems={wardrobeItems}
      savedOutfits={savedOutfits}
    />
  );
}
