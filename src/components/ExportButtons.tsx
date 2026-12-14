"use client";

import { useState } from "react";
import Link from "next/link";
import { QR_BASE_URL, QR_BASE_URL_ERROR } from "@/lib/config";
import { downloadCsv, downloadZip } from "@/lib/qr-client";
import type { CsvRow } from "@/lib/qr";

interface Props {
  getRows: () => Promise<CsvRow[]>;
  filenameBase: string;
  printHref: string;
  size?: "sm" | "md";
}

export function ExportButtons({ getRows, filenameBase, printHref, size = "md" }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const blocked = Boolean(QR_BASE_URL_ERROR);
  const sm = size === "sm" ? " btn-sm" : "";

  async function run(kind: "zip" | "csv") {
    setError(null);
    setBusy(kind === "zip" ? "Preparando…" : "CSV…");
    try {
      const rows = await getRows();
      if (rows.length === 0) throw new Error("No hay códigos para exportar.");
      if (kind === "csv") downloadCsv(rows, QR_BASE_URL, `${filenameBase}.csv`);
      else
        await downloadZip(rows, QR_BASE_URL, `${filenameBase}.zip`, (d, t) =>
          setBusy(`ZIP ${Math.round((d / t) * 100)}%`),
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo exportar.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn-outline${sm}`} disabled={blocked || !!busy} onClick={() => run("zip")}
          title={QR_BASE_URL_ERROR ?? "PNG y SVG de cada código, más un CSV, en un archivo ZIP"}>
          {busy?.startsWith("ZIP") || busy === "Preparando…" ? busy : "ZIP (PNG + SVG)"}
        </button>
        <button type="button" className={`btn-outline${sm}`} disabled={blocked || !!busy} onClick={() => run("csv")}
          title={QR_BASE_URL_ERROR ?? "Lista de códigos y URLs"}>
          {busy === "CSV…" ? busy : "CSV"}
        </button>
        {blocked ? (
          <span className={`btn-outline${sm} pointer-events-none opacity-50`} title={QR_BASE_URL_ERROR ?? ""}>Imprimir</span>
        ) : (
          <Link href={printHref} className={`btn-outline${sm}`}>Imprimir</Link>
        )}
      </div>
      {error && <p className="text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
}
