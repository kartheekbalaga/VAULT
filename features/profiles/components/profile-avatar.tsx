import { Avatar2DRig } from '@/features/avatar/components/avatar-2d-rig';
import type { Avatar2DIdentity } from '@/features/avatar/types';
import { cn } from '@/lib/utils';

interface ProfileAvatarProps {
  avatarKey: string;
  accentColor: string;
  name: string;
  avatarPreview?: Avatar2DIdentity | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-14 w-14 text-base',
  lg: 'h-24 w-24 text-2xl',
};

function renderEditorialGlyph(avatarKey: string, initial: string) {
  switch (avatarKey) {
    case 'silhouette-2':
      return (
        <svg viewBox="0 0 64 64" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <circle cx="32" cy="21" r="9" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M16 52c1.5-10 8-15 16-15s14.5 5 16 15"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path d="M25 38l7 7 7-7" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'silhouette-3':
      return (
        <svg viewBox="0 0 64 64" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <path d="M32 10l18 22-18 22-18-22 18-22Z" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="32" cy="32" r="6" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'silhouette-4':
      return (
        <svg viewBox="0 0 64 64" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <path
            d="M22 16h20l6 14-6 22H22l-6-22 6-14Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M26 16v36M38 16v36" stroke="currentColor" strokeWidth="1.2" opacity="0.65" />
        </svg>
      );
    case 'silhouette-5':
      return (
        <svg viewBox="0 0 64 64" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="19" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M24 22l8 20 8-20"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'silhouette-6':
      return (
        <span className="font-editorial font-semibold tracking-wider uppercase">{initial}</span>
      );
    case 'silhouette-1':
    default:
      return (
        <svg viewBox="0 0 64 64" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <circle cx="32" cy="22" r="8.5" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M17 51c2-9.5 7.8-14.5 15-14.5S45 41.5 47 51"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export function ProfileAvatar({
  avatarKey,
  accentColor,
  name,
  avatarPreview,
  size = 'md',
  className,
}: ProfileAvatarProps) {
  const initial = name.trim().charAt(0).toUpperCase() || 'V';

  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border bg-[var(--bg-elevated)] transition-transform duration-200',
        sizeMap[size],
        className,
      )}
      style={{
        borderColor: accentColor,
        color: accentColor,
        boxShadow: `inset 0 0 24px ${accentColor}18`,
      }}
    >
      {avatarPreview ? (
        <Avatar2DRig config={avatarPreview} compact className="h-full w-full" />
      ) : (
        renderEditorialGlyph(avatarKey, initial)
      )}
    </div>
  );
}
