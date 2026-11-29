"use client";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/client";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="p-2 rounded-md hover:bg-white/10 disabled:opacity-50"
      aria-label="Log out"
      title="Log out"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/api/auth/logout");
        window.location.href = "/";
      }}
    >
      <LogOut className="size-5" aria-hidden />
    </button>
  );
}
