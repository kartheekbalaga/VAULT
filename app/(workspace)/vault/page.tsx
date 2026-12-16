import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import { getItemRecognizer } from '@/lib/ai/gemini-item-recognizer';
import {
  getWardrobeTaxonomy,
  listWardrobeItemsForProfile,
  requireActiveWardrobeContext,
} from '@/features/wardrobe/server';
import { MyVaultWorkspace } from '@/features/wardrobe/components/my-vault-workspace';
import { WardrobeGridSkeleton } from '@/features/wardrobe/components/wardrobe-skeleton';

export const metadata = {
  title: 'My Vault',
};

export const dynamic = 'force-dynamic';

export default async function MyVaultPage() {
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
              Every wardrobe in VAULT is strictly isolated to its member&rsquo;s{' '}
              <code>profile_id</code>. Choose or create a family profile to open your digital
              wardrobe.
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

  const [{ categories, subcategories }, items] = await Promise.all([
    getWardrobeTaxonomy(ctx.supabase),
    listWardrobeItemsForProfile(ctx.supabase, ctx.activeProfile.id),
  ]);

  const aiEnabled = getItemRecognizer().isEnabled();

  return (
    <Suspense fallback={<WardrobeGridSkeleton />}>
      <MyVaultWorkspace
        profileName={ctx.activeProfile.name}
        initialItems={items}
        categories={categories}
        subcategories={subcategories}
        aiEnabled={aiEnabled}
      />
    </Suspense>
  );
}
