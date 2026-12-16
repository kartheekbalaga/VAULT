'use client';

import Link from 'next/link';
import { AlertCircle, ArrowRight, Copy, Layers, Sparkles, TrendingUp } from 'lucide-react';
import { Button, Card, CardContent } from '@/components/ui';
import { formatCurrencyAmount } from '@/features/intelligence/analytics';
import type { WardrobeAnalyticsReport } from '@/features/intelligence/types';
import type { CurrencyCode } from '@/features/profiles/types';

interface AnalyticsWorkspaceProps {
  profileName: string;
  currency: CurrencyCode;
  report: WardrobeAnalyticsReport;
}

export function AnalyticsWorkspace({
  profileName,
  currency,
  report,
}: AnalyticsWorkspaceProps) {
  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-[0.24em] text-[var(--accent-champagne)] uppercase">
            {profileName}&rsquo;s Closet Insights
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Wardrobe Analytics
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
            An editorial snapshot of your wardrobe composition, piece longevity, rotation gaps,
            and cost-per-wear where purchase prices are recorded.
          </p>
        </div>

        <Link href="/vault">
          <Button variant="secondary" size="sm">
            <Layers className="h-3.5 w-3.5" />
            Manage Pieces in My Vault
          </Button>
        </Link>
      </div>

      {/* Key Editorial Figures */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-[11px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
              Active Wardrobe
            </p>
            <p className="font-editorial mt-2 text-4xl font-medium text-[var(--text-primary)]">
              {report.totalActiveItems}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {report.totalArchivedItems} archived
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-[11px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
              Wears Logged
            </p>
            <p className="font-editorial mt-2 text-4xl font-medium text-[var(--accent-champagne)]">
              {report.totalWearsRecorded}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Across outfit history</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-[11px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
              Ready Clean
            </p>
            <p className="font-editorial mt-2 text-4xl font-medium text-[var(--text-primary)]">
              {report.statusCounts.clean}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {report.statusCounts.laundry} in laundry · {report.statusCounts.worn} worn
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-[11px] tracking-[0.18em] text-[var(--text-muted)] uppercase">
              Favorited Pieces
            </p>
            <p className="font-editorial mt-2 text-4xl font-medium text-[var(--text-primary)]">
              {report.favoriteCount}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Signature rotation staples</p>
          </CardContent>
        </Card>
      </div>

      {/* Category Distribution + Gaps */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-medium">Category Composition</h2>
              <span className="text-xs text-[var(--text-muted)]">
                {report.totalActiveItems} active
              </span>
            </div>

            {report.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                Add pieces to your vault to view category composition.
              </p>
            ) : (
              <div className="space-y-4">
                {report.categoryBreakdown.map((cat) => (
                  <div key={cat.categorySlug} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">
                        {cat.categoryName}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {cat.count} {cat.count === 1 ? 'piece' : 'pieces'} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-champagne)]"
                        style={{ width: `${Math.max(cat.percentage, 6)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-5 p-6">
            <h2 className="font-editorial text-2xl font-medium">Gaps & Duplicate Checks</h2>

            {report.gaps.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs text-[var(--text-secondary)]">
                Your core wardrobe essentials cover tops, bottoms, footwear, layering, formal
                wear, and accents cleanly.
              </div>
            ) : (
              <div className="space-y-2.5">
                {report.gaps.map((gap) => (
                  <div
                    key={gap}
                    className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-champagne)]/30 bg-[var(--accent-champagne-soft)] p-3 text-xs text-[var(--text-primary)]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-champagne)]" />
                    <span>{gap}</span>
                  </div>
                ))}
              </div>
            )}

            {report.duplicateHints.length > 0 ? (
              <div className="space-y-2 pt-2">
                <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.16em] text-[var(--text-muted)] uppercase">
                  <Copy className="h-3.5 w-3.5" />
                  Possible Near-Duplicates
                </p>
                {report.duplicateHints.map((hint) => (
                  <p
                    key={hint.key}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                  >
                    {hint.message}
                  </p>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Most Worn vs Rarely Used */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-medium">Most Worn Pieces</h2>
              <TrendingUp className="h-4 w-4 text-[var(--accent-champagne)]" />
            </div>
            {report.mostWorn.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Tap &ldquo;Worn Today&rdquo; in Outfit Studio or Favorites to track real wear counts.
              </p>
            ) : (
              <div className="space-y-2.5">
                {report.mostWorn.map((stat) => (
                  <div
                    key={stat.itemId}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{stat.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {stat.primaryColor} · {stat.subcategoryName}
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--accent-champagne-soft)] px-2.5 py-1 font-semibold text-[var(--accent-champagne)]">
                      {stat.wearCount} {stat.wearCount === 1 ? 'wear' : 'wears'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-medium">Rarely Used Pieces</h2>
              <Sparkles className="h-4 w-4 text-[var(--text-muted)]" />
            </div>
            {report.rarelyUsed.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Every active garment has been worn more than once.
              </p>
            ) : (
              <div className="space-y-2.5">
                {report.rarelyUsed.slice(0, 6).map((stat) => (
                  <div
                    key={stat.itemId}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{stat.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {stat.primaryColor} · {stat.subcategoryName}
                      </p>
                    </div>
                    <span className="text-[var(--text-secondary)]">
                      {stat.wearCount === 0 ? 'Unworn' : '1 wear'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Optional Cost-Per-Wear Ledger */}
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-2xl font-medium">Cost-Per-Wear Ledger</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Calculated only for pieces where you voluntarily entered an optional purchase price.
              </p>
            </div>
            <Link
              href="/studio"
              className="inline-flex items-center gap-1 text-xs font-medium tracking-wider text-[var(--accent-champagne)] uppercase hover:underline"
            >
              Build looks with unworn pieces
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {report.costPerWear.length === 0 ? (
            <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs text-[var(--text-secondary)]">
              No pieces have a purchase price yet. Add an optional purchase price while editing any
              piece in My Vault to track cost-per-wear.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {report.costPerWear.map((entry) => (
                <div
                  key={entry.itemId}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                >
                  <p className="font-medium text-[var(--text-primary)]">{entry.name}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Price: {formatCurrencyAmount(entry.purchasePrice, currency)} ·{' '}
                    {entry.wearCount} {entry.wearCount === 1 ? 'wear' : 'wears'}
                  </p>
                  <p className="font-editorial mt-3 text-2xl text-[var(--accent-champagne)]">
                    {entry.costPerWear !== null
                      ? `${formatCurrencyAmount(entry.costPerWear, currency)} / wear`
                      : 'Not worn yet'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
