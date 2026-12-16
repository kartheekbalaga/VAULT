'use client';

import { Component, useEffect, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { RotateCw } from 'lucide-react';
import { Skeleton } from '@/components/ui';
import { PHOTO_3D_RECONSTRUCTION_STATUS } from '@/features/avatar/photo-3d-reconstruction';
import type { AvatarConfig, CameraView3D, TryOnSelection } from '@/features/avatar/types';
import { cn } from '@/lib/utils';

const LazyAvatar3DScene = dynamic(() => import('./avatar-3d-scene').then((m) => m.Avatar3DScene), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6">
      <Skeleton className="h-64 w-40 rounded-3xl" />
      <p className="text-xs tracking-[0.2em] text-[var(--text-muted)] uppercase">
        Loading 3D studio…
      </p>
    </div>
  ),
});

class WebGLErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; fallback: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface Avatar3DViewerProps {
  config: AvatarConfig;
  selection: Partial<TryOnSelection>;
}

export function Avatar3DViewer({ config, selection }: Avatar3DViewerProps) {
  const [cameraView, setCameraView] = useState<CameraView3D>('front');
  const [autoRotate, setAutoRotate] = useState(false);

  useEffect(() => {
    try {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        setAutoRotate(false);
      }
    } catch {
      // Ignore
    }
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
          {(['front', 'side', 'back'] as CameraView3D[]).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => setCameraView(view)}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-1 text-[11px] font-medium tracking-wider uppercase transition-colors',
                cameraView === view
                  ? 'bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {view}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setAutoRotate((prev) => !prev)}
          className={cn(
            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] tracking-wider uppercase transition-colors',
            autoRotate
              ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
          )}
        >
          <RotateCw className="h-3.5 w-3.5" />
          {autoRotate ? '360° Spinning' : '360° Turntable'}
        </button>
      </div>

      {/* 3D WebGL Viewport */}
      <div className="h-[420px] w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0d0d10]">
        <WebGLErrorBoundary
          fallback={
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <p className="font-editorial text-2xl text-[#f5f0e8]">3D WebGL Unavailable</p>
              <p className="mt-2 max-w-sm text-xs text-[#bab3a6]">
                Your current browser context does not support WebGL rendering. Switch to the 2D
                Animated Avatar tab for instant garment visualization.
              </p>
            </div>
          }
        >
          <LazyAvatar3DScene
            config={config}
            selection={selection}
            cameraView={cameraView}
            autoRotate={autoRotate}
          />
        </WebGLErrorBoundary>
      </div>

      {/* Honest Visual Preview Notice & Photo-3D Extension Status */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)]">
        <p className="font-medium text-[var(--text-primary)]">
          Stylized preview, not an exact body or fit.
        </p>
        <p className="text-[var(--text-muted)]">
          Photo-based 3D body reconstruction:{' '}
          <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)] uppercase">
            {PHOTO_3D_RECONSTRUCTION_STATUS.label}
          </span>
        </p>
      </div>
    </div>
  );
}
