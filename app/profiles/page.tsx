import { redirect } from 'next/navigation';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';
import { ProfilePicker } from '@/features/profiles/components/profile-picker';

export const dynamic = 'force-dynamic';

export default async function ProfilesPage() {
  const workspace = await getAuthenticatedProfileWorkspace();

  if (!workspace) {
    redirect('/login?next=/profiles');
  }

  return (
    <ProfilePicker
      initialAccount={workspace.account}
      initialProfiles={workspace.profiles}
      initialActiveProfileId={workspace.activeProfile?.id ?? null}
      userEmail={workspace.user.email}
    />
  );
}
