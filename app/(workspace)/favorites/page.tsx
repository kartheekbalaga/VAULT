import { ComingSoonPage } from '@/components/layout/coming-soon-page';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';

export const metadata = {
  title: 'Favorites',
};

export default async function FavoritesPage() {
  const workspace = await getAuthenticatedProfileWorkspace();

  return (
    <ComingSoonPage
      sectionLabel="Saved Collections"
      title="Favorites"
      phaseTag="Phase 3"
      description="Coming soon. Your database-backed saved outfits, curated look collections, and redesigned outfit variations will live here permanently across sessions and devices."
      activeProfile={workspace?.activeProfile ?? null}
    />
  );
}
