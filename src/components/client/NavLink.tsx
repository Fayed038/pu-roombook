"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/admin" ? path === "/admin" || path.startsWith("/admin/bookings") : path === href || path.startsWith(href + "/");
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center whitespace-nowrap px-3 py-1.5 rounded-md font-bold transition-colors ${
        active ? "bg-white text-ink" : "text-white/85 hover:text-white hover:bg-white/10"
      }`}
    >
      {children}
    </Link>
  );
}
