import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'vault',
    supabaseConfigured: isSupabaseConfigured(),
  });
}
