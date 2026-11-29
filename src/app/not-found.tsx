import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center grid justify-items-center gap-4">
      <span className="placard text-5xl px-4">404</span>
      <h1 className="text-5xl">This room doesn&apos;t exist</h1>
      <p className="text-muted">The page or room may have been moved or closed. Search the full list instead.</p>
      <Link href="/rooms" className="btn btn-primary">
        Find a room
      </Link>
    </div>
  );
}
