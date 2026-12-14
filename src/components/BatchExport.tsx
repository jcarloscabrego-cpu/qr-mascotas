"use client";

import { createClient } from "@/lib/supabase/client";
import { fetchBatchCodes } from "@/lib/queries";
import { ExportButtons } from "./ExportButtons";

export function BatchExport({ batchId, label, size }: { batchId: string; label: string; size?: "sm" | "md" }) {
  return (
    <ExportButtons
      size={size}
      filenameBase={`QR-${label}`}
      printHref={`/admin/imprimir?lote=${batchId}`}
      getRows={() => fetchBatchCodes(createClient(), batchId)}
    />
  );
}
