import { redirect } from 'next/navigation';
import { getAuthenticatedProfileWorkspace } from '@/features/profiles/server';

export const dynamic = 'force-dynamic';

export default async function RootPage() {
  const workspace = await getAuthenticatedProfileWorkspace();

  if (!workspace) {
    redirect('/login');
  }

  if (workspace.activeProfile) {
    redirect('/vault');
  }

  redirect('/profiles');
}
