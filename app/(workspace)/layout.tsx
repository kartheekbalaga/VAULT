import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';
import { AppShell } from '@/components/layout/app-shell';

export const dynamic = 'force-dynamic';

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const workspace = await getAuthenticatedProfileWorkspace();

  if (!workspace) {
    redirect('/login');
  }

  return (
    <AppShell
      profiles={workspace.profiles}
      activeProfile={workspace.activeProfile}
      householdName={workspace.account.household_name}
    >
      {children}
    </AppShell>
  );
}
