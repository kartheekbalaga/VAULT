import { AuthForm } from '@/features/auth/components/auth-form';
import { isSupabaseConfigured } from '@/lib/supabase/env';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <AuthForm
      mode="login"
      supabaseConfigured={isSupabaseConfigured()}
      nextPath={params.next ?? '/profiles'}
    />
  );
}
