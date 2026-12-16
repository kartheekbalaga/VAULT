'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[VAULT] Route boundary caught error:', error.message);
  }, [error]);

  const rawMsg = error.message ?? '';
  const isMissingSchema =
    rawMsg.includes('does not exist') ||
    rawMsg.includes('schema cache') ||
    rawMsg.includes('relation') ||
    rawMsg.includes('column');
  const isDev = process.env.NODE_ENV !== 'production';

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <Card elevated className="max-w-lg border-[var(--border-strong)]/40">
        <CardContent className="flex flex-col items-center p-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--accent-champagne)]">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <h1 className="font-editorial mt-4 text-3xl font-medium text-[var(--text-primary)]">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            This view hit an unexpected snag. Your wardrobe data and profiles remain safe.
          </p>

          {isMissingSchema ? (
            <div className="mt-4 w-full rounded-xl border border-[var(--border-strong)]/40 bg-[var(--accent-champagne-soft)] p-3 text-left text-xs text-[var(--text-primary)]">
              <p className="font-semibold text-[var(--accent-champagne)]">
                Database setup incomplete
              </p>
              <p className="mt-1 text-[var(--text-secondary)]">
                A Supabase table or column is missing. Run all SQL files{' '}
                <code>0001</code> through <code>0006</code> from <code>supabase/migrations/</code>{' '}
                in your Supabase Dashboard → SQL Editor, then click <strong>Try Again</strong>.
              </p>
            </div>
          ) : null}

          {isDev && rawMsg ? (
            <pre className="mt-3 w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-left text-[11px] whitespace-pre-wrap text-[var(--status-danger)]">
              {rawMsg}
            </pre>
          ) : null}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={reset}>
              <RotateCcw className="h-4 w-4" />
              Try Again
            </Button>
            <Link href="/profiles">
              <Button variant="secondary">Profile Switcher</Button>
            </Link>
            <Link href="/login">
              <Button variant="ghost">Login</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
