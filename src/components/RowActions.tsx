"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { QR_BASE_URL, QR_BASE_URL_ERROR } from "@/lib/config";
import { downloadPng, downloadSvg } from "@/lib/qr-client";
import type { QrStatus } from "@/lib/types";

export function StatusToggle({ id, status, size = "sm" }: { id: string; status: QrStatus; size?: "sm" | "md" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sm = size === "sm" ? " btn-sm" : "";

  async function run(action: "activate" | "deactivate") {
    if (action === "deactivate" && !confirm("¿Desactivar este código? Quien lo escanee verá que está inactivo.")) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("set_qr_status", { p_ids: [id], p_action: action });
    setBusy(false);
    if (error) setError(error.message);
    else router.refresh();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {status === "inactive" || status === "assigned" ? (
        <button type="button" className={`btn-accent${sm}`} disabled={busy} onClick={() => run("activate")}>
          {status === "inactive" ? "Reactivar" : "Activar"}
        </button>
      ) : null}
      {status !== "inactive" ? (
        <button type="button" className={`btn-danger${sm}`} disabled={busy} onClick={() => run("deactivate")}>
          Desactivar
        </button>
      ) : null}
      {error && <span className="w-full text-xs text-red-700">{error}</span>}
    </span>
  );
}

export function DownloadButtons({ code, size = "sm" }: { code: string; size?: "sm" | "md" }) {
  const sm = size === "sm" ? " btn-sm" : "";
  const blocked = Boolean(QR_BASE_URL_ERROR);
  return (
    <span className="inline-flex gap-1.5">
      <button type="button" className={`btn-outline${sm}`} disabled={blocked} title={QR_BASE_URL_ERROR ?? "Descargar PNG"}
        onClick={() => downloadPng(code, QR_BASE_URL)}>PNG</button>
      <button type="button" className={`btn-outline${sm}`} disabled={blocked} title={QR_BASE_URL_ERROR ?? "Descargar SVG"}
        onClick={() => downloadSvg(code, QR_BASE_URL)}>SVG</button>
    </span>
  );
}
