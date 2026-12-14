import { STATUS_LABEL, type QrStatus } from "@/lib/types";

const STYLES: Record<QrStatus, string> = {
  available: "bg-navy-100 text-navy-800",
  assigned: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  active: "bg-mint-100 text-mint-700 ring-1 ring-mint-300",
  inactive: "bg-red-50 text-red-700 ring-1 ring-red-200",
};

export function StatusBadge({ status }: { status: QrStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLES[status]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}
