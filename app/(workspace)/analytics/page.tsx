import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import {
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { listOutfitHistoryForProfile } from '@/features/outfits/server';
import { computeWardrobeAnalytics } from '@/features/intelligence/analytics';
import { AnalyticsWorkspace } from '@/features/intelligence/components/analytics-workspace';

export const metadata = {
  title: 'Wardrobe Analytics',
};

export const dynamic = 'force-dynamic';

export default async function AnalyticsPage() {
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
              Wardrobe analytics are isolated per profile. Choose a profile to inspect your closet
              metrics.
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

  const [items, history] = await Promise.all([
    listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id, { signUrls: false }),
    listOutfitHistoryForProfile(ctx.supabase, ctx.activeProfile.id, 180),
  ]);

  const currency = ctx.activeProfile.currency ?? ctx.account.default_currency;
  const report = computeWardrobeAnalytics(items, history, currency);

  return (
    <AnalyticsWorkspace
      profileName={ctx.activeProfile.name}
      currency={currency}
      report={report}
    />
  );
}
