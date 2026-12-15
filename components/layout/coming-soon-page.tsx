import Link from 'next/link';
import { ArrowRight, Clock } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import type { FamilyProfile } from '@/features/profiles/types';

interface ComingSoonPageProps {
  sectionLabel: string;
  title: string;
  phaseTag: string;
  description: string;
  activeProfile: FamilyProfile | null;
}

export function ComingSoonPage({
  sectionLabel,
  title,
  phaseTag,
  description,
  activeProfile,
}: ComingSoonPageProps) {
  return (
    <div className="mx-auto max-w-4xl py-6 sm:py-12">
      <div className="mb-8 space-y-3">
        <p className="text-xs tracking-[0.26em] text-[var(--accent-champagne)] uppercase">
          {sectionLabel}
        </p>
        <h1 className="font-editorial text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
          {title}
        </h1>
      </div>

      <Card elevated className="overflow-hidden border-[var(--border-strong)]/40">
        <CardContent className="p-8 sm:p-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] px-3.5 py-1 text-xs font-medium tracking-[0.18em] text-[var(--accent-champagne)] uppercase">
            <Clock className="h-3.5 w-3.5" />
            Coming soon · {phaseTag}
          </div>

          <h2 className="font-editorial mt-6 text-3xl font-medium text-[var(--text-primary)] sm:text-4xl">
            {activeProfile
              ? `Reserved for ${activeProfile.name}'s private space`
              : 'Select a family profile to continue'}
          </h2>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            {description}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-6">
            <Link href="/profiles">
              <Button variant="secondary">
                {activeProfile ? 'Switch Family Profile' : 'Choose a Profile'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            {activeProfile ? (
              <span className="text-xs tracking-wider text-[var(--text-muted)] uppercase">
                Active profile scope:{' '}
                <code className="text-[var(--text-secondary)]">
                  {activeProfile.id.slice(0, 8)}…
                </code>
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
