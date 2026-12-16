import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { buildEmptyLearnedStyle } from '@/features/intelligence/style-learner';
import { getStylePreferencesForProfile } from '@/features/intelligence/server';
import { MyStyleWorkspace } from '@/features/intelligence/components/my-style-workspace';

export const metadata = {
  title: 'My Style',
};

export const dynamic = 'force-dynamic';

export default async function MyStylePage() {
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
              Personal style preferences belong strictly to each family profile. Select a profile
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

  const [stored, items] = await Promise.all([
    getStylePreferencesForProfile(ctx.supabase, ctx.activeProfile.id),
    listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id, { signUrls: false }),
  ]);

  return (
    <MyStyleWorkspace
      profileName={ctx.activeProfile.name}
      initialPreferences={stored ?? buildEmptyLearnedStyle(ctx.activeProfile.id)}
      initialStored={stored !== null}
      items={items}
    />
  );
}
