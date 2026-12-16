'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { Eye, EyeOff, Lock, Sparkles } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { Button, Card, CardContent, CardHeader, Input, useToast } from '@/components/ui';

interface AuthFormProps {
  mode: 'login' | 'signup';
  supabaseConfigured: boolean;
  nextPath?: string;
}

export function AuthForm({ mode, supabaseConfigured, nextPath = '/profiles' }: AuthFormProps) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const isSignup = mode === 'signup';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (!supabaseConfigured) {
      setErrorMessage(
        'Supabase environment variables are not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    if (isSignup && password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (isSignup && password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();

      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/profiles`,
          },
        });

        if (error) {
          setErrorMessage(error.message);
          return;
        }

        if (data.session) {
          pushToast({
            tone: 'success',
            title: 'Family Vault created',
            description: 'Add your household profiles to begin.',
          });
          router.replace('/profiles');
          router.refresh();
        } else {
          setConfirmationSent(true);
          pushToast({
            tone: 'info',
            title: 'Confirm your email',
            description: 'We sent a verification link to unlock your family vault.',
          });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(error.message);
          return;
        }

        pushToast({
          tone: 'success',
          title: 'Welcome back to VAULT',
          description: 'Select a family profile to enter.',
        });
        router.replace(nextPath.startsWith('/') ? nextPath : '/profiles');
        router.refresh();
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[var(--bg-canvas)] lg:grid-cols-12">
      {/* Editorial Brand Showcase */}
      <div className="relative flex flex-col justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 sm:px-12 lg:col-span-6 lg:border-r lg:border-b-0 lg:px-16 lg:py-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-editorial flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-lg text-[var(--accent-champagne)]">
              V
            </span>
            <span className="font-editorial text-xl tracking-[0.26em] text-[var(--text-primary)]">
              VAULT
            </span>
          </div>
          <span className="text-[11px] tracking-[0.22em] text-[var(--text-muted)] uppercase">
            Atelier Edition
          </span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="my-12 max-w-lg lg:my-0"
        >
          <p className="mb-4 inline-flex items-center gap-2 text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Private Family Wardrobe Ecosystem
          </p>
          <h1 className="font-editorial text-4xl leading-[1.08] font-medium text-[var(--text-primary)] sm:text-5xl lg:text-6xl">
            Every person has a wardrobe. VAULT gives it{' '}
            <span className="text-[var(--accent-champagne)] italic">intelligence</span>.
          </h1>
          <p className="mt-6 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            One household account. Isolated private spaces for every family member—curated garments,
            personalized styling, and bespoke avatars behind profile-level security.
          </p>
        </motion.div>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-[var(--border-subtle)] pt-6 text-xs tracking-[0.16em] text-[var(--text-muted)] uppercase">
          <span>Profile-Isolated RLS</span>
          <span>Dark &amp; Cream Atelier</span>
          <span>Optional 4-Digit PINs</span>
        </div>
      </div>

      {/* Authentication Panel */}
      <div className="flex items-center justify-center px-5 py-12 sm:px-10 lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          {!supabaseConfigured ? (
            <div className="mb-6 rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] p-4 text-xs leading-relaxed text-[var(--text-primary)]">
              <p className="font-semibold tracking-wider text-[var(--accent-champagne)] uppercase">
                Supabase Setup Pending
              </p>
              <p className="mt-1 text-[var(--text-secondary)]">
                Add <code className="text-[var(--text-primary)]">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code className="text-[var(--text-primary)]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{' '}
                <code className="text-[var(--text-primary)]">.env.local</code>, then restart the dev
                server to enable authentication.
              </p>
            </div>
          ) : null}

          <Card className="border-[var(--border-subtle)]">
            <CardHeader>
              <p className="text-[11px] tracking-[0.22em] text-[var(--accent-champagne)] uppercase">
                {isSignup ? 'Household Registration' : 'Household Sign In'}
              </p>
              <h2 className="font-editorial text-3xl font-medium text-[var(--text-primary)]">
                {isSignup ? 'Create your Family Vault' : 'Enter the Atelier'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {isSignup
                  ? 'One primary household login unlocks individual profiles for each family member.'
                  : 'Sign in with your household email to access your family profiles.'}
              </p>
            </CardHeader>

            <CardContent>
              {confirmationSent ? (
                <div className="space-y-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-5 text-sm">
                  <p className="font-medium text-[var(--text-primary)]">
                    Check your inbox to confirm your account
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    We sent a confirmation link to{' '}
                    <span className="text-[var(--text-primary)]">{email}</span>. Once confirmed,
                    sign in to set up your family profiles.
                  </p>
                  <Link href="/login" className="block">
                    <Button variant="secondary" className="w-full">
                      Return to Sign In
                    </Button>
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Input
                    label="Household Email"
                    type="email"
                    autoComplete="email"
                    placeholder="family@atelier.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />

                  <div className="relative">
                    <Input
                      label="Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSignup ? 'new-password' : 'current-password'}
                      placeholder={isSignup ? 'Minimum 8 characters' : 'Enter your password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-8 right-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {isSignup ? (
                    <Input
                      label="Confirm Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  ) : null}

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
                    >
                      {errorMessage}
                    </div>
                  ) : null}

                  <Button type="submit" className="mt-2 w-full" size="lg" isLoading={submitting}>
                    <Lock className="h-4 w-4" />
                    {isSignup ? 'Create Family Account' : 'Unlock Family Profiles'}
                  </Button>
                </form>
              )}

              <div className="mt-6 border-t border-[var(--border-subtle)] pt-5 text-center text-sm text-[var(--text-secondary)]">
                {isSignup ? (
                  <>
                    Already have a household vault?{' '}
                    <Link
                      href="/login"
                      className="font-medium text-[var(--accent-champagne)] hover:underline"
                    >
                      Sign in
                    </Link>
                  </>
                ) : (
                  <>
                    New to VAULT?{' '}
                    <Link
                      href="/signup"
                      className="font-medium text-[var(--accent-champagne)] hover:underline"
                    >
                      Create a family account
                    </Link>
                  </>
                )}
                <p className="mt-3 text-xs text-[var(--text-muted)]">
                  <Link href="/privacy" className="hover:text-[var(--text-primary)] hover:underline">
                    Privacy &amp; Data Policy
                  </Link>
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
