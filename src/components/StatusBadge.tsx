const STYLES: Record<string, { label: string; cls: string }> = {
  pending: { label: "Awaiting approval", cls: "bg-signal-soft text-ink border-signal" },
  approved: { label: "Approved", cls: "bg-free-soft text-free border-free/40" },
  rejected: { label: "Rejected", cls: "bg-stop-soft text-stop border-stop/40" },
  cancelled: { label: "Cancelled", cls: "bg-paper text-muted border-line" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STYLES[status] ?? { label: status, cls: "bg-paper text-muted border-line" };
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${s.cls}`}>{s.label}</span>;
}
