"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center grid justify-items-center gap-4">
      <h1 className="text-5xl">Something went wrong</h1>
      <p className="text-muted">The page couldn&apos;t load. It may be a brief connection problem. Try again, and if it keeps happening, contact the Facilities Office.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
