'use client';

import { motion } from 'motion/react';
import { Heart, Images, Shirt } from 'lucide-react';
import { FASHION_COLORS, STATUS_LABELS } from '@/features/wardrobe/constants';
import type { ItemStatus, WardrobeItem } from '@/features/wardrobe/types';
import { cn } from '@/lib/utils';

interface WardrobeCardProps {
  item: WardrobeItem;
  index: number;
  onOpenDetail: (item: WardrobeItem) => void;
  onToggleFavorite: (item: WardrobeItem) => void;
  onCycleStatus: (item: WardrobeItem) => void;
}

const COLOR_HEX_BY_NAME = new Map(FASHION_COLORS.map((c) => [c.name.toLowerCase(), c.hex]));

const STATUS_BADGE_CLASSES: Record<ItemStatus, string> = {
  clean: 'border-[var(--status-success)]/40 bg-black/65 text-[#b5dec2]',
  worn: 'border-[var(--accent-champagne)]/45 bg-black/65 text-[#e6cfa8]',
  laundry: 'border-[var(--status-danger)]/45 bg-black/65 text-[#f0b4b4]',
};

export function WardrobeCard({
  item,
  index,
  onOpenDetail,
  onToggleFavorite,
  onCycleStatus,
}: WardrobeCardProps) {
  const primaryPhoto = item.photos.find((p) => p.is_primary) ?? item.photos[0] ?? null;
  const displayUrl = primaryPhoto?.thumbnail_url ?? primaryPhoto?.signed_url ?? null;
  const primaryHex = COLOR_HEX_BY_NAME.get(item.primary_color.toLowerCase()) ?? '#888888';
  const secondaryHex = item.secondary_color
    ? (COLOR_HEX_BY_NAME.get(item.secondary_color.toLowerCase()) ?? '#B0B0B0')
    : null;

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.42,
        delay: Math.min(index * 0.04, 0.32),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors duration-200 hover:border-[var(--border-strong)]"
      style={{ boxShadow: 'var(--shadow-editorial)' }}
    >
      {/* Portrait Image Frame */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[var(--bg-elevated)]">
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="block h-full w-full cursor-pointer text-left focus-visible:ring-2 focus-visible:ring-[var(--accent-champagne)] focus-visible:outline-none"
          aria-label={`View ${item.name}`}
        >
          {displayUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={displayUrl}
              alt={item.name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--accent-champagne)]">
                <Shirt className="h-6 w-6" />
              </span>
              <span className="text-[11px] tracking-[0.2em] text-[var(--text-muted)] uppercase">
                No photograph yet
              </span>
            </div>
          )}
        </button>

        {/* Top-left Status Quick-Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCycleStatus(item);
          }}
          title="Click to cycle status (Clean → Worn → Laundry)"
          className={cn(
            'absolute top-3 left-3 cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-medium tracking-[0.16em] uppercase backdrop-blur-md transition-opacity hover:opacity-90',
            STATUS_BADGE_CLASSES[item.status],
          )}
        >
          {STATUS_LABELS[item.status]}
        </button>

        {/* Top-right Favorite Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(item);
          }}
          aria-label={
            item.is_favorite ? `Remove ${item.name} from favorites` : `Favorite ${item.name}`
          }
          className="absolute top-3 right-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/55 text-[#f5f0e8] backdrop-blur-md transition-transform duration-200 hover:scale-105"
        >
          <Heart
            className={cn(
              'h-4 w-4 transition-colors',
              item.is_favorite ? 'fill-[#d4b88c] text-[#d4b88c]' : 'text-[#f5f0e8]',
            )}
          />
        </button>

        {/* Multi-photo counter badge */}
        {item.photos.length > 1 ? (
          <div className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[10px] tracking-wider text-[#f5f0e8] backdrop-blur-md">
            <Images className="h-3 w-3 text-[var(--accent-champagne)]" />
            <span>{item.photos.length}</span>
          </div>
        ) : null}
      </div>

      {/* Editorial Metadata */}
      <button
        type="button"
        onClick={() => onOpenDetail(item)}
        className="flex flex-1 cursor-pointer flex-col justify-between p-5 text-left"
      >
        <div>
          <p className="text-[10px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
            {item.category_name} · {item.subcategory_name}
          </p>
          <h3 className="font-editorial mt-1.5 line-clamp-1 text-2xl font-medium text-[var(--text-primary)]">
            {item.name}
          </h3>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex -space-x-1">
              <span
                className="h-3.5 w-3.5 rounded-full border border-white/25"
                style={{ backgroundColor: primaryHex }}
                title={item.primary_color}
              />
              {secondaryHex ? (
                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/25"
                  style={{ backgroundColor: secondaryHex }}
                  title={item.secondary_color ?? undefined}
                />
              ) : null}
            </span>
            <span className="truncate">{item.primary_color}</span>
          </span>

          <span className="shrink-0 text-[11px] tracking-wider text-[var(--text-muted)] uppercase">
            {item.style}
          </span>
        </div>
      </button>
    </motion.article>
  );
}
