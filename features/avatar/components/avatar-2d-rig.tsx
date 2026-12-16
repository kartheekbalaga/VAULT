'use client';

import { motion } from 'motion/react';
import { resolveGarmentHex } from '@/features/avatar/constants';
import type { AvatarConfig, TryOnSelection } from '@/features/avatar/types';

interface Avatar2DRigProps {
  config: Pick<
    AvatarConfig,
    'hair_style' | 'hair_color' | 'skin_tone' | 'face_shape' | 'expression' | 'pose'
  >;
  selection?: Partial<TryOnSelection>;
  accessories?: import('@/features/wardrobe/types').WardrobeItem[];
  compact?: boolean;
  className?: string;
}

function renderHeadShape(faceShape: AvatarConfig['face_shape'], skinTone: string) {
  switch (faceShape) {
    case 'round':
      return <ellipse cx="100" cy="60" rx="24" ry="25" fill={skinTone} />;
    case 'square':
      return <rect x="78" y="34" width="44" height="52" rx="14" fill={skinTone} />;
    case 'heart':
      return (
        <path
          d="M77 54c0-14 10-22 23-22s23 8 23 22c0 16-14 33-23 34-9-1-23-18-23-34Z"
          fill={skinTone}
        />
      );
    case 'oval':
    default:
      return <ellipse cx="100" cy="60" rx="22" ry="27" fill={skinTone} />;
  }
}

function renderHairBack(style: AvatarConfig['hair_style'], color: string) {
  switch (style) {
    case 'long-layered':
      return <path d="M72 52c-10 18-13 50-8 78h68c5-28 2-60-8-78-6-18-46-18-52 0Z" fill={color} />;
    case 'wavy-bob':
      return <path d="M72 48c-9 16-9 38-3 46h58c6-8 6-30-3-46-6-16-46-16-52 0Z" fill={color} />;
    case 'bun':
      return <circle cx="100" cy="24" r="13" fill={color} />;
    default:
      return null;
  }
}

function renderHairFront(style: AvatarConfig['hair_style'], color: string) {
  switch (style) {
    case 'buzz':
      return (
        <path d="M78 52c0-17 10-27 22-27s22 10 22 27c-5-7-13-10-22-10s-17 3-22 10Z" fill={color} />
      );
    case 'curls':
      return (
        <g fill={color}>
          <circle cx="84" cy="36" r="10" />
          <circle cx="100" cy="31" r="11" />
          <circle cx="116" cy="36" r="10" />
          <circle cx="76" cy="48" r="8" />
          <circle cx="124" cy="48" r="8" />
        </g>
      );
    case 'bun':
    case 'long-layered':
    case 'wavy-bob':
      return (
        <path d="M76 54c0-20 11-30 24-30s24 10 24 30c-7-10-16-14-24-14s-17 4-24 14Z" fill={color} />
      );
    case 'classic-short':
    default:
      return (
        <path
          d="M77 53c0-19 10-29 23-29s23 10 23 29c-4-9-11-15-21-15-9 0-17 4-25 15Z"
          fill={color}
        />
      );
  }
}

function renderMouth(expression: AvatarConfig['expression']) {
  switch (expression) {
    case 'smiling':
      return (
        <path
          d="M93 74c3.5 4.5 10.5 4.5 14 0"
          stroke="#5b3328"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'editorial':
      return <path d="M95 75h10" stroke="#5b3328" strokeWidth="1.7" strokeLinecap="round" />;
    case 'relaxed':
      return (
        <path
          d="M94 74.5c3 2 9 2 12 0"
          stroke="#5b3328"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'confident':
    default:
      return (
        <path
          d="M94 74c4 3 9 2.5 12.5-0.5"
          stroke="#5b3328"
          strokeWidth="1.7"
          strokeLinecap="round"
          fill="none"
        />
      );
  }
}

export function Avatar2DRig({
  config,
  selection = {},
  accessories = [],
  compact = false,
  className,
}: Avatar2DRigProps) {
  const topColor = resolveGarmentHex(selection.top?.primary_color, '#27272e');
  const bottomColor = resolveGarmentHex(selection.bottom?.primary_color, '#191a1f');
  const shoeColor = resolveGarmentHex(selection.footwear?.primary_color, '#111114');
  const outerwearColor = selection.outerwear
    ? resolveGarmentHex(selection.outerwear.primary_color, '#3e352c')
    : null;
  const beltColor = selection.belt
    ? resolveGarmentHex(selection.belt.primary_color, '#1a1512')
    : null;
  const bagColor = selection.bag ? resolveGarmentHex(selection.bag.primary_color, '#583B2B') : null;

  const isDress = selection.top?.subcategory_slug === 'dresses';
  const isShorts = selection.bottom?.subcategory_slug === 'shorts';
  const accessoryList = [
    ...(selection.accessory ? [selection.accessory] : []),
    ...accessories,
  ];
  const hasSunglasses = accessoryList.some((a) => a.subcategory_slug === 'sunglasses');
  const hasHat = accessoryList.some(
    (a) => a.subcategory_slug === 'caps' || a.subcategory_slug === 'hats',
  );
  const hasWatch = accessoryList.some((a) => a.subcategory_slug === 'watches');

  const poseRotate = config.pose === 'editorial' ? -2.5 : config.pose === 'walk' ? 1.5 : 0;

  if (compact) {
    return (
      <svg viewBox="0 0 200 170" className={className} role="img" aria-label="2D avatar badge">
        {renderHairBack(config.hair_style, config.hair_color)}
        <rect x="91" y="84" width="18" height="22" rx="8" fill={config.skin_tone} />
        <path d="M52 162c6-34 22-50 48-50s42 16 48 50H52Z" fill={topColor} />
        {renderHeadShape(config.face_shape, config.skin_tone)}
        {renderHairFront(config.hair_style, config.hair_color)}
        <circle cx="92" cy="59" r="2.2" fill="#1a1715" />
        <circle cx="108" cy="59" r="2.2" fill="#1a1715" />
        {renderMouth(config.expression)}
      </svg>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: config.pose === 'walk' ? [0, -4, 0] : [0, -2, 0],
        rotate: poseRotate,
      }}
      transition={{
        opacity: { duration: 0.35 },
        scale: { duration: 0.35 },
        y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
      }}
      className={className}
    >
      <svg
        viewBox="0 0 200 410"
        className="mx-auto h-full w-full max-w-[280px] drop-shadow-2xl"
        role="img"
        aria-label="Personalized 2D animated avatar"
      >
        {/* Subtle studio floor shadow */}
        <ellipse cx="100" cy="392" rx="46" ry="8" fill="rgba(0,0,0,0.28)" />

        {/* Hair Back Layer */}
        {renderHairBack(config.hair_style, config.hair_color)}

        {/* Arms (behind/beside torso) */}
        <path
          d={config.pose === 'editorial' ? 'M62 118l-16 62 10 38' : 'M62 118l-10 66 4 42'}
          stroke={outerwearColor ?? topColor}
          strokeWidth="15"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d={config.pose === 'walk' ? 'M138 118l14 64-4 38' : 'M138 118l10 66-4 42'}
          stroke={outerwearColor ?? topColor}
          strokeWidth="15"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Hands */}
        <circle
          cx={config.pose === 'editorial' ? 56 : 56}
          cy={226}
          r="6.5"
          fill={config.skin_tone}
        />
        <circle cx={config.pose === 'walk' ? 148 : 144} cy={224} r="6.5" fill={config.skin_tone} />

        {/* Watch Accessory on Wrist */}
        {hasWatch ? <rect x="50" y="211" width="12" height="5" rx="2" fill="#d4b88c" /> : null}

        {/* Legs (visible if shorts or dress) */}
        <rect x="78" y="218" width="16" height="146" rx="7" fill={config.skin_tone} />
        <rect x="106" y="218" width="16" height="146" rx="7" fill={config.skin_tone} />

        {/* Bottom Wear (unless full dress) */}
        {!isDress ? (
          <g>
            <path
              d={
                isShorts
                  ? 'M71 210h58l-3 56h-22l-4-28-4 28H74l-3-56Z'
                  : 'M71 210h58l-5 152h-19l-5-110-5 110H76l-5-152Z'
              }
              fill={bottomColor}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          </g>
        ) : null}

        {/* Footwear */}
        <path
          d="M73 362h22c2 12 1 20-8 22H71c-4 0-5-10 2-22Z"
          fill={shoeColor}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />
        <path
          d="M105 362h22c7 12 6 22 2 22h-16c-9-2-10-10-8-22Z"
          fill={shoeColor}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />

        {/* Neck */}
        <rect x="91" y="84" width="18" height="24" rx="8" fill={config.skin_tone} />

        {/* Top Wear / Dress */}
        <path
          d={
            isDress
              ? 'M62 114c10-9 24-12 38-12s28 3 38 12l6 100 10 92H46l10-92 6-100Z'
              : 'M62 114c10-9 24-12 38-12s28 3 38 12l-6 98H68l-6-98Z'
          }
          fill={topColor}
          stroke="rgba(255,255,255,0.09)"
          strokeWidth="1"
        />

        {/* Collar detail for shirts/formal */}
        {selection.top?.subcategory_slug === 'shirts' ||
        selection.top?.subcategory_slug === 'formal-wear' ? (
          <path
            d="M88 104l12 16 12-16"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.5"
            fill="none"
          />
        ) : null}

        {/* Outerwear Jacket Layer */}
        {outerwearColor ? (
          <g>
            <path
              d="M59 112c9-8 19-10 30-10l-3 114H64l-5-104Z"
              fill={outerwearColor}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
            <path
              d="M141 112c-9-8-19-10-30-10l3 114h22l5-104Z"
              fill={outerwearColor}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
          </g>
        ) : null}

        {/* Belt */}
        {beltColor && !isDress ? (
          <g>
            <rect x="68" y="206" width="64" height="8" rx="2" fill={beltColor} />
            <rect x="95" y="205" width="10" height="10" rx="2" fill="#d4b88c" />
          </g>
        ) : null}

        {/* Bag Accessory */}
        {bagColor ? (
          <g>
            <path d="M132 108l22 108" stroke={bagColor} strokeWidth="3" opacity="0.9" />
            <rect
              x="140"
              y="214"
              width="24"
              height="30"
              rx="5"
              fill={bagColor}
              stroke="#d4b88c"
              strokeWidth="1"
            />
          </g>
        ) : null}

        {/* Head & Facial Features */}
        {renderHeadShape(config.face_shape, config.skin_tone)}
        {renderHairFront(config.hair_style, config.hair_color)}

        {hasSunglasses ? (
          <g>
            <rect
              x="81"
              y="54"
              width="16"
              height="9"
              rx="3"
              fill="#121215"
              stroke="#d4b88c"
              strokeWidth="1"
            />
            <rect
              x="103"
              y="54"
              width="16"
              height="9"
              rx="3"
              fill="#121215"
              stroke="#d4b88c"
              strokeWidth="1"
            />
            <line x1="97" y1="57" x2="103" y2="57" stroke="#d4b88c" strokeWidth="1.2" />
          </g>
        ) : (
          <g>
            <circle cx="92" cy="59" r="2.2" fill="#1a1715" />
            <circle cx="108" cy="59" r="2.2" fill="#1a1715" />
          </g>
        )}

        {renderMouth(config.expression)}

        {/* Hat / Cap */}
        {hasHat ? (
          <g>
            <path d="M74 42c4-14 14-20 26-20s22 6 26 20H74Z" fill="#232329" />
            <path d="M68 42h64" stroke="#d4b88c" strokeWidth="3" strokeLinecap="round" />
          </g>
        ) : null}
      </svg>
    </motion.div>
  );
}
