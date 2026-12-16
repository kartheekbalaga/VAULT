import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { listSavedOutfitsForProfile } from '@/features/outfits/server';
import { getAvatarConfigForProfile, listGeneratedImagesForProfile } from '@/features/avatar/server';
import { VirtualTryOnWorkspace } from '@/features/avatar/components/virtual-try-on-workspace';

export const metadata = {
  title: 'Virtual Try-On',
};

export const dynamic = 'force-dynamic';

export default async function VirtualTryOnPage({
  searchParams,
}: {
  searchParams: Promise<{ outfit?: string }>;
}) {
  const ctx = await requireActiveWardrobeContext();
  const params = await searchParams;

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
              Virtual Try-On uses your own wardrobe and avatar configuration. Choose a profile
              first.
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
  const [savedOutfits, avatarConfig, generatedImages] = await Promise.all([
    listSavedOutfitsForProfile(ctx.supabase, ctx.activeProfile.id, wardrobeItems),
    getAvatarConfigForProfile(ctx.supabase, ctx.activeProfile.id),
    listGeneratedImagesForProfile(ctx.supabase, ctx.activeProfile.id),
  ]);

  return (
    <VirtualTryOnWorkspace
      profileName={ctx.activeProfile.name}
      avatarConfig={avatarConfig}
      wardrobeItems={wardrobeItems}
      savedOutfits={savedOutfits}
      generatedImages={generatedImages}
      initialOutfitId={params.outfit ?? null}
    />
  );
}
