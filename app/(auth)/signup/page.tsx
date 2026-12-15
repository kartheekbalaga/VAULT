import { AuthForm } from '@/features/auth/components/auth-form';
import { isSupabaseConfigured } from '@/lib/supabase/env';

export default function SignupPage() {
  return <AuthForm mode="signup" supabaseConfigured={isSupabaseConfigured()} />;
}
