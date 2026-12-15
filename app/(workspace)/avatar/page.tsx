import { ComingSoonPage } from '@/components/layout/coming-soon-page';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';

export const metadata = {
  title: 'Avatar Studio',
};

export default async function AvatarStudioPage() {
  const workspace = await getAuthenticatedProfileWorkspace();

  return (
    <ComingSoonPage
      sectionLabel="Virtual Atelier"
      title="Avatar Studio"
      phaseTag="Phase 4"
      description="Coming soon. Your 2D animated character, parametric 3D avatar preview, and optional AI fashion lookbook studio will be built here as decoupled experiences tied to your profile."
      activeProfile={workspace?.activeProfile ?? null}
    />
  );
}
