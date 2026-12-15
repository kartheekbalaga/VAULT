import { ComingSoonPage } from '@/components/layout/coming-soon-page';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';

export const metadata = {
  title: 'Outfit Studio',
};

export default async function OutfitStudioPage() {
  const workspace = await getAuthenticatedProfileWorkspace();

  return (
    <ComingSoonPage
      sectionLabel="Personal Stylist"
      title="Outfit Studio"
      phaseTag="Phase 3"
      description="Coming soon. Interactive occasion and mood styling, rules-based outfit combinations, and Outfit Remix variations built strictly from your own wardrobe will appear here."
      activeProfile={workspace?.activeProfile ?? null}
    />
  );
}
