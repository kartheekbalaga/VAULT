import { NextResponse } from 'next/server';
import { getItemRecognizer } from '@/lib/ai/gemini-item-recognizer';
import { checkRateLimit } from '@/lib/security/rate-limit';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type AllowedImageMimeType,
} from '@/features/wardrobe/image-pipeline';
import { requireActiveWardrobeContext } from '@/features/wardrobe/server';

export async function GET() {
  const ctx = await requireActiveWardrobeContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
  }

  const rate = checkRateLimit(`recognize:${ctx.activeProfile.id}`, 15, 5 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        enabled: true,
        suggestion: null,
        error: `AI recognition rate limit reached. Try again in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 },
    );
  }

  const recognizer = getItemRecognizer();
  return NextResponse.json({
    enabled: recognizer.isEnabled(),
    provider: recognizer.isEnabled() ? recognizer.providerName : null,
  });
}

export async function POST(request: Request) {
  const ctx = await requireActiveWardrobeContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Active profile required' }, { status: 401 });
  }

  const rate = checkRateLimit(`recognize:${ctx.activeProfile.id}`, 15, 5 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        enabled: true,
        suggestion: null,
        error: `AI recognition rate limit reached. Try again in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 },
    );
  }

  const recognizer = getItemRecognizer();
  if (!recognizer.isEnabled()) {
    return NextResponse.json({
      enabled: false,
      suggestion: null,
      notice: 'AI recognition is not configured. Continue with manual entry.',
    });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('photo');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Photo file is required.' }, { status: 400 });
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedImageMimeType)) {
      return NextResponse.json(
        { error: 'Unsupported photo type for recognition.' },
        { status: 400 },
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Photo exceeds 5 MB limit.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const suggestion = await recognizer.recognize({
      imageBase64: buffer.toString('base64'),
      mimeType: file.type as AllowedImageMimeType,
    });

    if (!suggestion) {
      return NextResponse.json({
        enabled: true,
        suggestion: null,
        notice:
          recognizer.getLastError?.() ??
          'AI recognition was unavailable or timed out. Continue manually.',
      });
    }

    return NextResponse.json({
      enabled: true,
      suggestion,
    });
  } catch {
    return NextResponse.json({
      enabled: true,
      suggestion: null,
      notice: 'AI recognition could not complete. Continue manually.',
    });
  }
}
