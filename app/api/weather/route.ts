import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { getWeatherProvider } from '@/lib/weather/open-meteo';

export async function GET(request: Request) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local-client';
  const rate = checkRateLimit(`weather:${clientIp}`, 30, 5 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        available: false,
        snapshot: null,
        message: `Weather lookup rate limited for ${rate.retryAfterSeconds}s. Use manual weather selection.`,
      },
      { status: 429 },
    );
  }

  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get('lat');
  const lonRaw = searchParams.get('lon');

  const latitude = latRaw ? Number(latRaw) : NaN;
  const longitude = lonRaw ? Number(lonRaw) : NaN;

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return NextResponse.json(
      {
        available: false,
        snapshot: null,
        message: 'Valid latitude and longitude are required. Use manual weather selection instead.',
      },
      { status: 400 },
    );
  }

  try {
    const provider = getWeatherProvider();
    const snapshot = await provider.getCurrentWeather({ latitude, longitude });

    if (!snapshot) {
      return NextResponse.json(
        {
          available: false,
          snapshot: null,
          message: 'Live weather service is currently unavailable. Please choose weather manually.',
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }

    return NextResponse.json(
      {
        available: true,
        snapshot,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        available: false,
        snapshot: null,
        message: 'Live weather lookup failed. Manual weather selection remains active.',
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
}
