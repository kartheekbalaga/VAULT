import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { listOutfitHistoryForProfile, listSavedOutfitsForProfile } from '@/features/outfits/server';
import { getStylePreferencesForProfile } from '@/features/intelligence/server';
import { getOutfitRecommender } from '@/features/outfits/engine/rules-recommender';
import { OutfitStudioWorkspace } from '@/features/outfits/components/outfit-studio-workspace';

export const metadata = {
  title: 'Outfit Studio',
};

export const dynamic = 'force-dynamic';

export default async function OutfitStudioPage() {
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
              Outfit Studio generates looks exclusively from your own profile&rsquo;s wardrobe.
              Choose a family profile first.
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
  const [savedOutfits, history, learnedPreferences] = await Promise.all([
    listSavedOutfitsForProfile(ctx.supabase, ctx.activeProfile.id, wardrobeItems),
    listOutfitHistoryForProfile(ctx.supabase, ctx.activeProfile.id, 60),
    getStylePreferencesForProfile(ctx.supabase, ctx.activeProfile.id),
  ]);

  const tempUnit = ctx.activeProfile.temp_unit ?? ctx.account.default_temp_unit;

  const initialRecommendations = getOutfitRecommender().recommend({
    items: wardrobeItems,
    preferences: { occasion: 'Office', priority: 'balanced', shuffleSeed: 0 },
    wearHistory: history.map((h) => ({
      itemIds: h.item_ids ?? [],
      wornDate: h.worn_date,
    })),
    learnedPreferences,
    limit: 5,
  });

  return (
    <OutfitStudioWorkspace
      profileName={ctx.activeProfile.name}
      tempUnit={tempUnit}
      learningActive={Boolean(learnedPreferences?.learning_enabled)}
      initialWardrobeItems={wardrobeItems}
      initialSavedOutfits={savedOutfits}
      initialHistory={history}
      initialRecommendationResult={initialRecommendations}
    />
  );
}
