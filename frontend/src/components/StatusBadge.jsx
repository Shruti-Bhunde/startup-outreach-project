const STATUS_STYLES = {
  Draft: {
    pill: "bg-amber-50 text-amber-700 border-amber-200/90",
    dot: "bg-amber-500",
  },
  Approved: {
    pill: "bg-blue-50 text-blue-700 border-blue-200/90",
    dot: "bg-blue-600",
  },
  Sent: {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200/90",
    dot: "bg-emerald-500",
  },
  Failed: {
    pill: "bg-rose-50 text-rose-700 border-rose-200/90",
    dot: "bg-rose-500",
  },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_STYLES[status] || {
    pill: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {status || "Unknown"}
    </span>
  );
}
