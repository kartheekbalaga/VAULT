import { ComingSoonPage } from '@/components/layout/coming-soon-page';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';

export const metadata = {
  title: 'My Vault',
};

export default async function MyVaultPage() {
  const workspace = await getAuthenticatedProfileWorkspace();

  return (
    <ComingSoonPage
      sectionLabel="Digital Wardrobe"
      title="My Vault"
      phaseTag="Phase 2"
      description="Coming soon. Your personal clothing, footwear, bags, and accessories archive will live here—isolated strictly to your profile_id and protected by Row Level Security."
      activeProfile={workspace?.activeProfile ?? null}
    />
  );
}
