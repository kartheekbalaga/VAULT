import { NextResponse } from 'next/server';
import { toFriendlyApiError } from '@/lib/errors';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';
import { getAvatarConfigForProfile } from '@/features/avatar/server';
import type {
  AvatarExpression,
  AvatarPose,
  BodyBuild,
  FaceShape,
  HairStyle,
} from '@/features/avatar/types';

const VALID_HAIR = new Set<HairStyle>([
  'classic-short',
  'wavy-bob',
  'long-layered',
  'buzz',
  'bun',
  'curls',
]);
const VALID_FACE = new Set<FaceShape>(['oval', 'round', 'square', 'heart']);
const VALID_EXPRESSION = new Set<AvatarExpression>([
  'confident',
  'smiling',
  'editorial',
  'relaxed',
]);
const VALID_POSE = new Set<AvatarPose>(['standing', 'editorial', 'walk']);
const VALID_BUILD = new Set<BodyBuild>(['slim', 'balanced', 'athletic', 'broad']);

function parseOptionalMetric(val: unknown, min: number, max: number): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const num = Number(val);
  if (Number.isNaN(num) || num < min || num > max) {
    throw new Error(`Measurement must be between ${min} and ${max}.`);
  }
  return Math.round(num * 10) / 10;
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const config = await getAvatarConfigForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json({ config }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load avatar config';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  }

  try {
    const ctx = await requireActiveWardrobeContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const updates: Record<string, unknown> = {
      profile_id: ctx.activeProfile.id,
    };

    if (typeof body.hair_style === 'string' && VALID_HAIR.has(body.hair_style as HairStyle)) {
      updates.hair_style = body.hair_style;
    }
    if (typeof body.hair_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.hair_color)) {
      updates.hair_color = body.hair_color;
    }
    if (typeof body.skin_tone === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.skin_tone)) {
      updates.skin_tone = body.skin_tone;
    }
    if (typeof body.face_shape === 'string' && VALID_FACE.has(body.face_shape as FaceShape)) {
      updates.face_shape = body.face_shape;
    }
    if (
      typeof body.expression === 'string' &&
      VALID_EXPRESSION.has(body.expression as AvatarExpression)
    ) {
      updates.expression = body.expression;
    }
    if (typeof body.pose === 'string' && VALID_POSE.has(body.pose as AvatarPose)) {
      updates.pose = body.pose;
    }
    if (typeof body.body_build === 'string' && VALID_BUILD.has(body.body_build as BodyBuild)) {
      updates.body_build = body.body_build;
    }

    const heightCm = parseOptionalMetric(body.height_cm, 80, 230);
    if (heightCm !== undefined) updates.height_cm = heightCm;

    const weightKg = parseOptionalMetric(body.weight_kg, 20, 250);
    if (weightKg !== undefined) updates.weight_kg = weightKg;

    const shoulderCm = parseOptionalMetric(body.shoulder_width_cm, 25, 75);
    if (shoulderCm !== undefined) updates.shoulder_width_cm = shoulderCm;

    const chestCm = parseOptionalMetric(body.chest_cm, 50, 170);
    if (chestCm !== undefined) updates.chest_cm = chestCm;

    const waistCm = parseOptionalMetric(body.waist_cm, 40, 160);
    if (waistCm !== undefined) updates.waist_cm = waistCm;

    const hipCm = parseOptionalMetric(body.hip_cm, 50, 180);
    if (hipCm !== undefined) updates.hip_cm = hipCm;

    const { error } = await ctx.supabase
      .from('avatar_configs')
      .upsert(updates, { onConflict: 'profile_id' });

    if (error) {
      return NextResponse.json(
        { error: toFriendlyApiError('api.avatar.config.put', error, 'Could not save avatar settings.') },
        { status: 400 },
      );
    }

    const config = await getAvatarConfigForProfile(ctx.supabase, ctx.activeProfile.id);
    return NextResponse.json({ config }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: toFriendlyApiError('api.avatar.config.put', err, 'Failed to save avatar settings.') },
      { status: 400 },
    );
  }
}
