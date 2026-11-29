import Link from "next/link";
import { ShieldAlert } from "lucide-react";

// Rendered with a real HTTP 403 status when a non-admin opens an admin page.
export default function Forbidden() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center grid justify-items-center gap-4">
      <ShieldAlert className="size-14 text-stop" aria-hidden />
      <h1 className="text-6xl">403: Admins only</h1>
      <p className="text-muted">
        This area is for the Facilities Office. Your account doesn&apos;t have access, and this attempt has been recorded in the security log.
      </p>
      <Link href="/rooms" className="btn btn-primary">
        Back to rooms
      </Link>
    </div>
  );
}
