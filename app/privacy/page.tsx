import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';
import { PrivacyWorkspace } from '@/features/privacy/privacy-workspace';

export const metadata = {
  title: 'Privacy & Data Control',
};

export const dynamic = 'force-dynamic';

export default async function PrivacyPage() {
  try {
    const workspace = await getAuthenticatedProfileWorkspace();
    if (!workspace) {
      return (
        <PrivacyWorkspace
          authenticated={false}
          account={null}
          activeProfile={null}
          profilesCount={0}
        />
      );
    }

    return (
      <PrivacyWorkspace
        authenticated={true}
        account={workspace.account}
        activeProfile={workspace.activeProfile}
        profilesCount={workspace.profiles.length}
      />
    );
  } catch {
    return (
      <PrivacyWorkspace
        authenticated={false}
        account={null}
        activeProfile={null}
        profilesCount={0}
      />
    );
  }
}
