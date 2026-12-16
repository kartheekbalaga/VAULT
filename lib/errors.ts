import { logError } from '@/lib/logger';

/**
 * Logs technical server/database details for debugging while returning a safe,
 * plain-language message for the user interface.
 */
export function toFriendlyApiError(
  scope: string,
  error: unknown,
  fallback: string,
): string {
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : '';

  if (raw) {
    logError(scope, error);
  }

  const lower = raw.toLowerCase();

  if (lower.includes('schema cache') || (lower.includes('column') && lower.includes('does not exist'))) {
    return 'Your database needs the latest SQL update. Run supabase/STABILIZATION_SYNC.sql in Supabase SQL Editor and retry.';
  }
  if (lower.includes('relation') && lower.includes('does not exist')) {
    return 'A required VAULT database table is missing. Run supabase/STABILIZATION_SYNC.sql in Supabase SQL Editor.';
  }
  if (lower.includes('duplicate key') || lower.includes('already exists')) {
    return 'An entry with that same name already exists.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'You do not have permission to access or modify this record.';
  }
  if (lower.includes('violates check constraint')) {
    return 'One or more values are outside the allowed range. Please check your inputs.';
  }
  if (lower.includes('violates foreign key constraint')) {
    return 'A linked item or profile was not found.';
  }
  if (lower.includes('fetch failed') || lower.includes('network') || lower.includes('timeout')) {
    return 'Could not reach the server. Please check your internet connection and retry.';
  }

  return fallback;
}
