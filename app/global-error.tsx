'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" data-theme="dark" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 text-[#f5f0e8]">
        <div className="max-w-md rounded-3xl border border-[#f5f0e8]/15 bg-[#121215] p-8 text-center">
          <p className="text-xs tracking-[0.22em] text-[#d4b88c] uppercase">VAULT Recovery</p>
          <h1 className="mt-3 font-serif text-3xl font-medium">Unexpected application error</h1>
          <p className="mt-2 text-sm text-[#bab3a6]">
            Please reload to resume cleanly. ({error.digest ? `Ref: ${error.digest}` : 'Local session'})
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 cursor-pointer rounded-full bg-[#d4b88c] px-5 py-2.5 text-xs font-medium tracking-wider text-[#0c0c0e] uppercase"
          >
            Reload App
          </button>
        </div>
      </body>
    </html>
  );
}
