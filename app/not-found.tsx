import Link from 'next/link';
import { Button } from '@/components/ui';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center text-[var(--text-primary)]">
      <p className="text-xs tracking-[0.26em] text-[var(--accent-champagne)] uppercase">404</p>
      <h1 className="mt-3 font-editorial text-5xl font-medium">Page Not Found</h1>
      <p className="mt-3 max-w-md text-sm text-[var(--text-secondary)]">
        The atelier page you requested does not exist or has moved.
      </p>
      <Link href="/profiles" className="mt-8">
        <Button variant="secondary">Return to Family Profiles</Button>
      </Link>
    </div>
  );
}
