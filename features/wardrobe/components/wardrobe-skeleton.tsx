import { Skeleton } from '@/components/ui';

export function WardrobeGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      aria-label="Loading wardrobe items"
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <Skeleton className="aspect-[3/4] w-full rounded-none" />
          <div className="space-y-2.5 p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-4/5" />
            <div className="flex items-center gap-2 pt-1">
              <Skeleton className="h-3.5 w-3.5 rounded-full" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
